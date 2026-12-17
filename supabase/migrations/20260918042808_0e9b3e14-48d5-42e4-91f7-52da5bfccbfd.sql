select cron.unschedule('gsc-measure-outcomes-daily') where exists (select 1 from cron.job where jobname = 'gsc-measure-outcomes-daily');

select cron.schedule(
  'gsc-measure-outcomes-daily',
  '30 1 * * *',
  $$
  select net.http_post(
    url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/gsc-measure-outcomes',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);