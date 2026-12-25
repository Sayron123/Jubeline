-- Lets signed-in people delete plays from their own history. The app uses it for videos made for kids, which YouTube
-- asks apps not to track. The app keeps working before this runs: such videos stay out of the history people see and
-- are no longer uploaded, but plays uploaded earlier stay on the server.
-- The "own history" rule still limits everybody to their own rows. Safe to run twice.
begin;

grant delete on public.history to authenticated;

commit;
