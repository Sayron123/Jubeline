-- Lets a PC without an account show a pairing code, and lets a phone end its own pairing.
-- Needs anonymous sign-ins. A guest PC can only share its own remote channel:
-- the library, settings and device rules still require a real account.
begin;

-- Same as the base schema, except that a guest session may also ask for a code.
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
  if auth.uid() is null then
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

revoke execute on function public.create_pair_code() from public, anon;
grant execute on function public.create_pair_code() to authenticated;

drop policy if exists "guest leaves" on public.remote_links;
create policy "guest leaves" on public.remote_links for delete to authenticated
  using (guest = (select auth.uid()));

commit;
