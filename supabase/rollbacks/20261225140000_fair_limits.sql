-- Back to the limits of the base schema. Deletes no data.
begin;

drop trigger if exists playlists_row_size on public.playlists;
drop trigger if exists likes_row_size on public.likes;
drop trigger if exists history_row_size on public.history;
drop trigger if exists playlists_library_size on public.playlists;
drop trigger if exists likes_library_size on public.likes;
drop function if exists public.limit_row_size();
drop function if exists public.limit_library_size();

create or replace function public.trim_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.history h
  where h.user_id = new.user_id
    and h.played_at < (
      select min(played_at) from (
        select played_at from public.history
        where user_id = new.user_id
        order by played_at desc
        limit 200
      ) keep
    );
  return null;
end;
$$;

create or replace function public.claim_pair_code(p_code text)
returns table (owner_id uuid, problem text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o uuid;
  code_in text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then
    return query select null::uuid, 'sign_in'::text;
    return;
  end if;
  delete from public.pair_failures where at < now() - interval '10 minutes';
  if (select count(*) from public.pair_failures where guest = auth.uid()) >= 5
     or (select count(*) from public.pair_failures where at > now() - interval '1 minute') >= 30 then
    return query select null::uuid, 'locked'::text;
    return;
  end if;

  delete from public.pair_codes where code = code_in and expires_at > now() returning owner into o;
  if o is null then
    insert into public.pair_failures (guest) values (auth.uid());
    return query select null::uuid, 'invalid'::text;
    return;
  end if;
  if o = auth.uid() then
    return query select null::uuid, 'own_account'::text;
    return;
  end if;
  insert into public.remote_links (guest, owner) values (auth.uid(), o) on conflict do nothing;
  return query select o, null::text;
end;
$$;

commit;
