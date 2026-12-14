SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'bulletin-web3-weekend';
SELECT cron.schedule('bulletin-web3-weekend', '30 4 * * 6,0', $$
  SELECT net.http_post(
    url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/telegram-webhook?bot=bulletin',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('action','web3_weekend','trigger_token',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'article_maintenance_trigger_secret' LIMIT 1))
  );
$$);