-- Stops the daily job. Details it already deleted do not come back here: the app asks YouTube for them when the person
-- opens Jubeline. Without the job, details in accounts nobody opens get older than YouTube's 30 days.
-- pg_cron stays, as other jobs may use it.
begin;

select cron.unschedule(jobid) from cron.job where jobname = 'clean-old-songs';
drop function if exists public.clean_old_songs();
drop function if exists public.keep_songs(jsonb, timestamptz);
drop function if exists public.keep_song(jsonb, timestamptz);

commit;
