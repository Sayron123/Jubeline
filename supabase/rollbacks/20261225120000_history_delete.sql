-- People can no longer delete plays from their history on the server. Nothing that is saved changes.
begin;

revoke delete on public.history from authenticated;

commit;
