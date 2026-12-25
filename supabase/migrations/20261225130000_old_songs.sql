-- Deletes song details from YouTube (title, channel, picture address) before they are 30 days old, also in accounts
-- nobody opens anymore. YouTube asks for it (Developer Policies III.E.4.d). Only the video ID stays, and the app asks
-- YouTube for the rest when the person comes back. Runs once a day inside the database and uses no YouTube units.
-- Release an app version that fills songs in again (0.7.0) first: older ones keep showing "Loading song details".
-- Playlists and likes keep their updated_at, so a cleaned copy never beats a change a person made. Safe to run twice.
begin;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- One song as it may be kept. The same limit and text are in features/plist/age.ts.
-- 28 days, so that one missed run does no harm. The app itself asks again after 25.
-- A song without "checked" has no known age. It gets "seen", the time of its row when this job first met it, and counts
-- as 7 days older than that, because search results are cached for up to 7 days.
create or replace function public.keep_song(p_track jsonb, p_at timestamptz)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  now_ms constant numeric := floor(extract(epoch from now()) * 1000);
  day_ms constant numeric := 86400000;
  bare constant jsonb := jsonb_build_object(
    'id', p_track -> 'id', 'title', 'Loading song details', 'channel', '', 'thumb', '/mascots/chill.webp');
  got numeric;
begin
  if jsonb_typeof(p_track) is distinct from 'object' or p_track = bare then
    return p_track;
  end if;
  if jsonb_typeof(p_track -> 'checked') = 'number' then
    got := (p_track ->> 'checked')::numeric;
  elsif jsonb_typeof(p_track -> 'seen') = 'number' then
    got := (p_track ->> 'seen')::numeric - 7 * day_ms;
  else
    got := least(floor(extract(epoch from p_at) * 1000), now_ms);
    p_track := p_track || jsonb_build_object('seen', got);
    got := got - 7 * day_ms;
  end if;
  return case when now_ms - got >= 28 * day_ms then bare else p_track end;
end;
$$;

create or replace function public.keep_songs(p_tracks jsonb, p_at timestamptz)
returns jsonb
language sql stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.keep_song(t.song, p_at) order by t.n), '[]'::jsonb)
  from jsonb_array_elements(p_tracks) with ordinality as t (song, n)
$$;

create or replace function public.clean_old_songs()
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Each new value comes from the row itself, so a change that a person saves at the same moment is not lost.
  update public.playlists set tracks = public.keep_songs(tracks, updated_at)
    where tracks is distinct from public.keep_songs(tracks, updated_at);
  update public.likes set track = public.keep_song(track, updated_at)
    where track is distinct from public.keep_song(track, updated_at);
  update public.history set track = public.keep_song(track, played_at)
    where track is distinct from public.keep_song(track, played_at);
  -- Search results past their time are never served, but until now they were deleted only now and then.
  delete from public.api_cache where expires_at < now();
end;
$$;

revoke execute on function public.keep_song(jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.keep_songs(jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.clean_old_songs() from public, anon, authenticated;

-- Every day at 03:17 UTC. The same name replaces the job when this runs again.
select cron.schedule('clean-old-songs', '17 3 * * *', 'select public.clean_old_songs()');

commit;
