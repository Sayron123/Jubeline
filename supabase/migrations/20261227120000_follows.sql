-- Artists a person follows in Jubeline, synced like likes. It changes nothing on YouTube.
-- The app works before this runs: followed artists then stay on the device, and everything else syncs as before.
-- Needs the earlier files. Safe to run twice.
begin;

create table if not exists public.follows (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel_id text not null check (channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  -- From YouTube, so only with the time it said so. See clean_old_artists below.
  name text not null default '' check (char_length(name) <= 200),
  thumb text not null default '' check (char_length(thumb) <= 500),
  checked_at timestamptz,
  following boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, channel_id),
  check (checked_at is not null or (name = '' and thumb = ''))
);

alter table public.follows enable row level security;
drop policy if exists "own follows" on public.follows;
create policy "own follows" on public.follows for all to authenticated
  using (public.is_real_user() and user_id = (select auth.uid()))
  with check (public.is_real_user() and user_id = (select auth.uid()));
revoke all on public.follows from anon, authenticated;
grant select, insert, update on public.follows to authenticated;

-- Keeps 500 rows for each person: followed artists first, then the newest. The app follows at most 100.
create or replace function public.trim_follows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows f
  using (
    select channel_id from public.follows
    where user_id = auth.uid()
    order by following desc, updated_at desc, channel_id
    offset 500
  ) extra
  where f.user_id = auth.uid() and f.channel_id = extra.channel_id;
  return null;
end;
$$;
drop trigger if exists follows_trim on public.follows;
create trigger follows_trim after insert on public.follows
  for each statement execute function public.trim_follows();

-- Deletes names and pictures from YouTube before they are 30 days old, also in accounts nobody opens anymore
-- (Developer Policies III.E.4.d). The same 28 days as for songs. updated_at stays, so a cleaned copy never beats a
-- change a person made. The Following page asks YouTube for them again.
create or replace function public.clean_old_artists()
returns void
language sql
set search_path = ''
as $$
  update public.follows set name = '', thumb = '', checked_at = null
    where checked_at < now() - interval '28 days'
$$;

revoke execute on function public.trim_follows() from public, anon, authenticated;
revoke execute on function public.clean_old_artists() from public, anon, authenticated;

-- Every day at 03:27 UTC, after the songs. The same name replaces the job when this runs again.
select cron.schedule('clean-old-artists', '27 3 * * *', 'select public.clean_old_artists()');

notify pgrst, 'reload schema';

commit;
