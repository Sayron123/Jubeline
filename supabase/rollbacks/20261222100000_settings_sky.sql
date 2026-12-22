begin;

update public.settings set cfg = cfg - 'sky' where cfg ? 'sky';
alter table public.settings drop constraint settings_cfg_check;
alter table public.settings add constraint settings_cfg_check check (
  jsonb_typeof(cfg) = 'object' and octet_length(cfg::text) < 16384
  and cfg - array['lang','tone','voice','keys','thm','accent','glass','motion','intensity','mas'] = '{}'::jsonb
);

commit;
