CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
SELECT cron.schedule('daily-mix-curator', '0 0 * * *', $$
  SELECT net.http_post(
    url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/telegram-webhook',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"daily_mix"}'::jsonb
  );
$$);