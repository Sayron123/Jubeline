-- Undo for migrations/20261219000000_phase3.sql.
-- WARNING: this drops the synced library, pairing and counter tables with their data.
-- Run it only by copying it into a new migration (see supabase/README.md), never by hand.

drop policy if exists "remote channel write" on realtime.messages;
drop policy if exists "remote channel read" on realtime.messages;

drop function if exists public.cache_put(text, text, jsonb, integer);
drop function if exists public.cache_get(text, text);
drop function if exists public.get_daily(text, date);
drop function if exists public.lock_daily(text, date, integer);
drop function if exists public.take_daily(text, date, integer);
drop function if exists public.claim_pair_code(text);
drop function if exists public.create_pair_code();

drop table if exists public.api_cache;
drop table if exists public.api_usage;
drop table if exists public.pair_failures;
drop table if exists public.remote_links;
drop table if exists public.pair_codes;

drop trigger if exists history_trim on public.history;
drop function if exists public.trim_history();
drop table if exists public.history;
drop table if exists public.likes;
drop table if exists public.playlists;

drop function if exists public.is_real_user();
