-- Deletes every followed artist on the server. Those on people's own devices stay there, and the app keeps syncing the rest.
begin;

select cron.unschedule(jobid) from cron.job where jobname = 'clean-old-artists';
drop table if exists public.follows;
drop function if exists public.trim_follows();
drop function if exists public.clean_old_artists();

notify pgrst, 'reload schema';

commit;
