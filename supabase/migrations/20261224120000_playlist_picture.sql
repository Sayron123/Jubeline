-- Lets a playlist have a picture: a small square image, saved as text, and when it last changed.
-- The app keeps working before this runs: playlists sync as they did, and pictures stay on the device.
-- The rules for "playlists" cover the new columns too, so people see only their own pictures. Safe to run twice.
begin;

alter table public.playlists
  add column if not exists picture text
    constraint playlists_picture_check check (
      char_length(picture) <= 41000
      and picture ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$'
    ),
  add column if not exists picture_at timestamptz;

-- Tells the API about the new columns right away.
notify pgrst, 'reload schema';

commit;
