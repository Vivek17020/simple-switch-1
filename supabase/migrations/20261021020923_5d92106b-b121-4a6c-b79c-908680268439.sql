SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'bulletin-cluster-pulse';
SELECT cron.schedule('bulletin-cluster-pulse', '0 5,13 * * *', $$
  SELECT net.http_post(
    url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/telegram-webhook?bot=bulletin',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('action','cluster_pulse','trigger_token',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'article_maintenance_trigger_secret' LIMIT 1))
  );
$$);