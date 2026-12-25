-- Deletes every playlist picture on the server. Pictures on people's own devices stay there. The app keeps syncing playlists.
begin;

alter table public.playlists
  drop column if exists picture,
  drop column if exists picture_at;

notify pgrst, 'reload schema';

commit;
