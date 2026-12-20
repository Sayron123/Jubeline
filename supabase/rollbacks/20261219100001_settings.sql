begin;

drop trigger if exists jubeline_clear_usage on auth.users;
drop function if exists public.clear_usage();
drop function if exists public.remove_device(uuid);
drop function if exists public.sync_settings(uuid, jsonb, bigint, text, text);
drop table if exists public.devices;
drop table if exists public.settings;
drop function if exists public.active_account();

commit;
