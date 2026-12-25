-- Fair shares of what everybody uses together: space in the database and tries at pairing codes.
-- The numbers are far above normal use. A full library of 2,000 songs in one playlist takes less than 1 MB.
-- The size rules are triggers that look only at what a signed-in person saves. As table constraints they would also
-- stop the daily job (20261225130000_old_songs.sql) for everybody when a single row is over the limit.
-- Needs the earlier files. The app keeps working before this runs. Safe to run twice.
begin;

-- One song may take 4,000 bytes and one playlist 3,000,000. Arguments: the column and its limit.
create or replace function public.limit_row_size()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and octet_length((to_jsonb(new) -> tg_argv[0])::text) > tg_argv[1]::integer then
    raise exception 'too large to sync' using errcode = '54000'; -- the API answers 413
  end if;
  return new;
end;
$$;

-- Playlists, their pictures and likes may take 20 MB for each person. A row counts for at least 200 bytes.
create or replace function public.limit_library_size()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
  used bigint;
begin
  if me is null then
    return null;
  end if;
  -- One save at a time for each person, so that saves at the same moment count each other.
  perform pg_advisory_xact_lock(hashtextextended('library:' || me::text, 0));
  select
    coalesce((select sum(200 + pg_column_size(p.tracks) + coalesce(pg_column_size(p.picture), 0))
              from public.playlists p where p.user_id = me), 0)
    + coalesce((select sum(200 + pg_column_size(l.track)) from public.likes l where l.user_id = me), 0)
    into used;
  if used > 20000000 then
    raise exception 'library is full' using errcode = '54000';
  end if;
  return null;
end;
$$;

revoke execute on function public.limit_row_size() from public, anon, authenticated;
revoke execute on function public.limit_library_size() from public, anon, authenticated;

drop trigger if exists playlists_row_size on public.playlists;
create trigger playlists_row_size before insert or update on public.playlists
  for each row execute function public.limit_row_size('tracks', '3000000');
drop trigger if exists likes_row_size on public.likes;
create trigger likes_row_size before insert or update on public.likes
  for each row execute function public.limit_row_size('track', '4000');
drop trigger if exists history_row_size on public.history;
create trigger history_row_size before insert or update on public.history
  for each row execute function public.limit_row_size('track', '4000');

drop trigger if exists playlists_library_size on public.playlists;
create trigger playlists_library_size after insert or update on public.playlists
  for each statement execute function public.limit_library_size();
drop trigger if exists likes_library_size on public.likes;
create trigger likes_library_size after insert or update on public.likes
  for each statement execute function public.limit_library_size();

-- Keeps exactly the newest 200 plays, also when several have the same time.
create or replace function public.trim_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.history h
  using (
    select video_id, played_at from public.history
    where user_id = new.user_id
    order by played_at desc, video_id desc
    offset 200
  ) extra
  where h.user_id = new.user_id and h.video_id = extra.video_id and h.played_at = extra.played_at;
  return null;
end;
$$;

-- Same as the base schema, except for the limits. Five wrong codes in 10 minutes for each phone stay the real guard:
-- a code is one of 4 billion and lasts 5 minutes. The limit for all phones together is only a last resort.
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
  -- One try at a time for each phone, so that tries at the same moment count each other.
  perform pg_advisory_xact_lock(hashtextextended('pair:' || auth.uid()::text, 0));
  delete from public.pair_failures where at < now() - interval '10 minutes';
  if (select count(*) from public.pair_failures where guest = auth.uid()) >= 5
     or (select count(*) from public.pair_failures where at > now() - interval '1 minute') >= 600 then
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

commit;
