-- Jubeline Phase 3: sync, phone remote, shared counters and caches.
-- Run once in the Supabase SQL editor (or `supabase db push`). Safe to read: no secrets in here.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- Guests who pair a phone with a code sign in anonymously. They may use the
-- remote channel only, never the synced library.
create or replace function public.is_real_user()
returns boolean
language sql stable
as $$
  select auth.uid() is not null and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
$$;

-- ---------------------------------------------------------------------------
-- Synced library (one row per item, last write wins by updated_at)
-- ---------------------------------------------------------------------------
create table if not exists public.playlists (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  tracks jsonb not null default '[]'::jsonb check (jsonb_typeof(tracks) = 'array' and jsonb_array_length(tracks) <= 2000),
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists playlists_user_idx on public.playlists (user_id);

create table if not exists public.likes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  track jsonb not null,
  liked boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

create table if not exists public.history (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  played_at timestamptz not null,
  track jsonb not null,
  primary key (user_id, video_id, played_at)
);
create index if not exists history_recent_idx on public.history (user_id, played_at desc);

-- Keep only the newest 200 plays per user.
create or replace function public.trim_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.history h
  where h.user_id = new.user_id
    and h.played_at < (
      select min(played_at) from (
        select played_at from public.history
        where user_id = new.user_id
        order by played_at desc
        limit 200
      ) keep
    );
  return null;
end;
$$;
revoke execute on function public.trim_history() from public, anon, authenticated;

drop trigger if exists history_trim on public.history;
create trigger history_trim after insert on public.history
  for each row execute function public.trim_history();

alter table public.playlists enable row level security;
alter table public.likes enable row level security;
alter table public.history enable row level security;

drop policy if exists "own playlists" on public.playlists;
create policy "own playlists" on public.playlists for all to authenticated
  using (public.is_real_user() and user_id = (select auth.uid()))
  with check (public.is_real_user() and user_id = (select auth.uid()));

drop policy if exists "own likes" on public.likes;
create policy "own likes" on public.likes for all to authenticated
  using (public.is_real_user() and user_id = (select auth.uid()))
  with check (public.is_real_user() and user_id = (select auth.uid()));

drop policy if exists "own history" on public.history;
create policy "own history" on public.history for all to authenticated
  using (public.is_real_user() and user_id = (select auth.uid()))
  with check (public.is_real_user() and user_id = (select auth.uid()));

revoke all on public.playlists, public.likes, public.history from anon;

-- ---------------------------------------------------------------------------
-- Phone pairing
-- ---------------------------------------------------------------------------
create table if not exists public.pair_codes (
  code text primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists public.remote_links (
  guest uuid not null references auth.users (id) on delete cascade,
  owner uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guest, owner)
);
create index if not exists remote_links_owner_idx on public.remote_links (owner);

create table if not exists public.pair_failures (
  guest uuid not null,
  at timestamptz not null default now()
);
create index if not exists pair_failures_at_idx on public.pair_failures (at);

alter table public.pair_codes enable row level security;   -- no policies: only the functions below touch it
alter table public.pair_failures enable row level security; -- same
alter table public.remote_links enable row level security;

drop policy if exists "see own links" on public.remote_links;
create policy "see own links" on public.remote_links for select to authenticated
  using (owner = (select auth.uid()) or guest = (select auth.uid()));
drop policy if exists "owner removes links" on public.remote_links;
create policy "owner removes links" on public.remote_links for delete to authenticated
  using (owner = (select auth.uid()));

revoke all on public.pair_codes, public.pair_failures from anon, authenticated;
revoke all on public.remote_links from anon;
revoke insert, update on public.remote_links from authenticated;

-- A signed-in (non-guest) user asks for a one-time code, good for 5 minutes.
create or replace function public.create_pair_code()
returns table (pair_code text, pair_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  c text;
  exp timestamptz := now() + interval '5 minutes';
begin
  if not public.is_real_user() then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  delete from public.pair_codes pc where pc.owner = auth.uid() or pc.expires_at < now();
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      insert into public.pair_codes (code, owner, expires_at) values (c, auth.uid(), exp);
      exit;
    exception when unique_violation then
      null; -- extremely unlikely: pick another
    end;
  end loop;
  return query select c, exp;
end;
$$;

-- A guest (anonymous session) trades a code for access to that owner's remote channel.
-- Returns the owner id, which is the channel name suffix. Failures come back as a
-- message instead of an exception, so the failed-try counter is kept.
create or replace function public.claim_pair_code(p_code text)
returns table (owner_id uuid, problem text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o uuid;
  code_in text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then
    return query select null::uuid, 'sign_in'::text;
    return;
  end if;
  delete from public.pair_failures where at < now() - interval '10 minutes';
  if (select count(*) from public.pair_failures where guest = auth.uid()) >= 5
     or (select count(*) from public.pair_failures where at > now() - interval '1 minute') >= 30 then
    return query select null::uuid, 'locked'::text;
    return;
  end if;

  delete from public.pair_codes where code = code_in and expires_at > now() returning owner into o;
  if o is null then
    insert into public.pair_failures (guest) values (auth.uid());
    return query select null::uuid, 'invalid'::text;
    return;
  end if;
  if o = auth.uid() then
    return query select null::uuid, 'own_account'::text;
    return;
  end if;
  insert into public.remote_links (guest, owner) values (auth.uid(), o) on conflict do nothing;
  return query select o, null::text;
end;
$$;

revoke execute on function public.create_pair_code() from public, anon;
revoke execute on function public.claim_pair_code(text) from public, anon;
grant execute on function public.create_pair_code() to authenticated;
grant execute on function public.claim_pair_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: who may use the channel "remote:<owner id>"
-- Needs a private channel (the app sets config.private = true).
-- ---------------------------------------------------------------------------
drop policy if exists "remote channel read" on realtime.messages;
create policy "remote channel read" on realtime.messages for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and (
      (select realtime.topic()) = 'remote:' || (select auth.uid())::text
      or exists (
        select 1 from public.remote_links l
        where l.guest = (select auth.uid()) and 'remote:' || l.owner::text = (select realtime.topic())
      )
    )
  );

drop policy if exists "remote channel write" on realtime.messages;
create policy "remote channel write" on realtime.messages for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and (
      (select realtime.topic()) = 'remote:' || (select auth.uid())::text
      or exists (
        select 1 from public.remote_links l
        where l.guest = (select auth.uid()) and 'remote:' || l.owner::text = (select realtime.topic())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Shared counters and caches for the server routes (service role only)
-- ---------------------------------------------------------------------------
create table if not exists public.api_usage (
  name text not null,
  day date not null,
  count integer not null default 0,
  primary key (name, day)
);

create table if not exists public.api_cache (
  kind text not null,
  key text not null,
  value jsonb not null,
  expires_at timestamptz not null,
  primary key (kind, key)
);
create index if not exists api_cache_exp_idx on public.api_cache (expires_at);

alter table public.api_usage enable row level security; -- no policies: service role only
alter table public.api_cache enable row level security;
revoke all on public.api_usage, public.api_cache from anon, authenticated;

-- Take one unit of today's budget. Returns the count used after the call,
-- or -1 when the cap was already reached (nothing is added then).
create or replace function public.take_daily(p_name text, p_day date, p_cap integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  insert into public.api_usage as u (name, day, count) values (p_name, p_day, 1)
  on conflict (name, day) do update set count = u.count + 1 where u.count < p_cap
  returning u.count into used;
  if used is null then
    return -1;
  end if;
  if random() < 0.02 then
    delete from public.api_usage where day < p_day - 7;
  end if;
  return used;
end;
$$;

-- Stop for the rest of the day (the provider itself said its quota is gone).
create or replace function public.lock_daily(p_name text, p_day date, p_cap integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.api_usage as u (name, day, count) values (p_name, p_day, p_cap)
  on conflict (name, day) do update set count = greatest(u.count, p_cap);
$$;

create or replace function public.get_daily(p_name text, p_day date)
returns integer
language sql stable
security definer
set search_path = ''
as $$
  select coalesce((select count from public.api_usage where name = p_name and day = p_day), 0)
$$;

create or replace function public.cache_get(p_kind text, p_key text)
returns jsonb
language sql stable
security definer
set search_path = ''
as $$
  select value from public.api_cache where kind = p_kind and key = p_key and expires_at > now()
$$;

create or replace function public.cache_put(p_kind text, p_key text, p_value jsonb, p_ttl_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.api_cache as c (kind, key, value, expires_at)
  values (p_kind, left(p_key, 200), p_value, now() + make_interval(secs => p_ttl_seconds))
  on conflict (kind, key) do update set value = excluded.value, expires_at = excluded.expires_at;
  if random() < 0.05 then
    delete from public.api_cache where expires_at < now();
  end if;
end;
$$;

revoke execute on function public.take_daily(text, date, integer) from public, anon, authenticated;
revoke execute on function public.lock_daily(text, date, integer) from public, anon, authenticated;
revoke execute on function public.get_daily(text, date) from public, anon, authenticated;
revoke execute on function public.cache_get(text, text) from public, anon, authenticated;
revoke execute on function public.cache_put(text, text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.take_daily(text, date, integer) to service_role;
grant execute on function public.lock_daily(text, date, integer) to service_role;
grant execute on function public.get_daily(text, date) to service_role;
grant execute on function public.cache_get(text, text) to service_role;
grant execute on function public.cache_put(text, text, jsonb, integer) to service_role;
