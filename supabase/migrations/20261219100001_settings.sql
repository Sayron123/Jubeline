begin;

create table public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cfg jsonb not null check (
    jsonb_typeof(cfg) = 'object' and octet_length(cfg::text) < 16384
    and cfg - array['lang','tone','voice','keys','thm','accent','glass','motion','intensity','mas'] = '{}'::jsonb
  ),
  stamp bigint not null check (stamp between 0 and 9007199254740991)
);

create table public.devices (
  id uuid primary key references auth.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 64),
  platform text not null check (char_length(platform) between 1 and 64),
  last_seen timestamptz not null default now()
);

create index devices_owner on public.devices (user_id, last_seen desc);

create function public.active_account()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select user_id from auth.sessions
  where id = (auth.jwt() ->> 'session_id')::uuid
    and user_id = auth.uid() and public.is_real_user()
$$;

alter table public.settings enable row level security;
alter table public.devices enable row level security;

revoke all on public.settings, public.devices from public, anon, authenticated;
grant select, insert, update on public.settings, public.devices to authenticated;

create policy "own settings" on public.settings for all to authenticated
  using (user_id = (select public.active_account()))
  with check (user_id = (select public.active_account()));

create policy "own devices" on public.devices for all to authenticated
  using (user_id = (select public.active_account()))
  with check (
    user_id = (select public.active_account())
    and id = ((select auth.jwt()) ->> 'session_id')::uuid
  );

create function public.sync_settings(p_usr uuid, p_cfg jsonb, p_stamp bigint, p_name text, p_platform text)
returns jsonb
language plpgsql security invoker
set search_path = ''
as $$
declare
  sid uuid := (auth.jwt() ->> 'session_id')::uuid;
begin
  if p_usr is null or p_usr is distinct from public.active_account() then
    return null;
  end if;

  insert into public.devices (id, user_id, name, platform)
    values (sid, p_usr, p_name, p_platform)
    on conflict (id) do update set last_seen = now(), name = p_name, platform = p_platform;

  insert into public.settings (user_id, cfg, stamp)
    values (p_usr, p_cfg, p_stamp)
    on conflict (user_id) do update set cfg = p_cfg, stamp = p_stamp
      where public.settings.stamp < p_stamp;

  return (
    select jsonb_build_object('dev', sid, 'cfg', cfg, 'stamp', stamp)
    from public.settings where user_id = p_usr
  );
end;
$$;

create function public.remove_device(p_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from auth.sessions s using public.devices d
    where s.id = p_id and d.id = s.id
      and s.user_id = d.user_id and s.user_id = public.active_account();
  return found;
end;
$$;

revoke all on function public.active_account(), public.sync_settings(uuid, jsonb, bigint, text, text), public.remove_device(uuid) from public, anon;
grant execute on function public.active_account(), public.sync_settings(uuid, jsonb, bigint, text, text), public.remove_device(uuid) to authenticated;

create function public.clear_usage()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.api_usage where name in ('search:u:' || old.id::text, 'puff:u:' || old.id::text);
  delete from public.pair_failures where guest = old.id;
  return old;
end;
$$;

revoke all on function public.clear_usage() from public, anon, authenticated;
create trigger jubeline_clear_usage after delete on auth.users
  for each row execute function public.clear_usage();

commit;
