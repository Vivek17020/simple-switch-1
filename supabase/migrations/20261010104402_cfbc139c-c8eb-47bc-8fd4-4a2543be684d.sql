CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'bulletin-seo-pulse';
SELECT cron.schedule('bulletin-seo-pulse', '30 2 * * *', $$
  SELECT net.http_post(
    url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/telegram-webhook?bot=bulletin',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('action','pulse','trigger_token',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'article_maintenance_trigger_secret' LIMIT 1))
  );
$$);