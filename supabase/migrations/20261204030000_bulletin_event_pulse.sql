-- Weekly free event intake: Sundays 03:00 UTC. New conferences are staged pending; admins publish with one Telegram tap.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'bulletin-event-pulse';
SELECT cron.schedule('bulletin-event-pulse', '0 3 * * 0', $$
  SELECT net.http_post(
    url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/telegram-webhook?bot=bulletin',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('action','event_pulse','trigger_token',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'article_maintenance_trigger_secret' LIMIT 1))
  );
$$);
