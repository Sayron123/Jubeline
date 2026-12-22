-- Pairing codes need an account on the PC again. Pairings that guests already made are removed.
begin;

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
  if not public.is_real_user() then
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

delete from public.pair_codes pc using auth.users u where u.id = pc.owner and u.is_anonymous;
delete from public.remote_links l using auth.users u where u.id = l.owner and u.is_anonymous;

commit;
