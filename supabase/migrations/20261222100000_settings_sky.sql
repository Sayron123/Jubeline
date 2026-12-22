-- Lets synced settings hold the two background colors, under the "sky" key.
-- The app keeps working before this runs: it syncs everything else and leaves the colors on the device.
begin;

alter table public.settings drop constraint settings_cfg_check;
alter table public.settings add constraint settings_cfg_check check (
  jsonb_typeof(cfg) = 'object' and octet_length(cfg::text) < 16384
  and cfg - array['lang','tone','voice','keys','thm','accent','sky','glass','motion','intensity','mas'] = '{}'::jsonb
);

commit;
