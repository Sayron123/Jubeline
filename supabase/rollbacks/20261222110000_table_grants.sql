-- Stops library sync and the phone remote for everyone.
-- On a database created before 30 October 2026 this also removes access that Supabase granted by itself.
begin;

revoke select, insert, update on public.playlists, public.likes, public.history from authenticated;
revoke select, delete on public.remote_links from authenticated;

commit;
