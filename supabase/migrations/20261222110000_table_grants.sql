-- Lets signed-in people reach the library and pairing tables through the API.
-- Supabase stopped granting this by itself on 30 October 2026, so on a newer database
-- the base schema leaves every sync and every remote connection refused with 42501.
-- Row level security still decides which rows each person sees. Safe to run twice.
begin;

grant select, insert, update on public.playlists, public.likes, public.history to authenticated;
grant select, delete on public.remote_links to authenticated;
grant execute on function public.is_real_user() to authenticated;

commit;
