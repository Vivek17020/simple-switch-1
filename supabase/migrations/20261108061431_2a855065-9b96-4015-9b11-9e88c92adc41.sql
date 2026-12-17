CREATE TABLE public.exam_cluster_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  exam_name text NOT NULL,
  exam_slug text NOT NULL,
  exam_master_slug text NOT NULL,
  category text NOT NULL,
  conducted_by text,
  purpose text,
  sibling_type text NOT NULL,
  target_query text NOT NULL,
  priority integer NOT NULL DEFAULT 0,
  exam_covered boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'backlog',
  article_id uuid,
  existing_article_id uuid,
  tg_chat_id bigint,
  tg_message_id bigint,
  last_error text,
  drafted_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_cluster_queries TO authenticated;
GRANT ALL ON public.exam_cluster_queries TO service_role;
ALTER TABLE public.exam_cluster_queries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage exam cluster plan" ON public.exam_cluster_queries FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER exam_cluster_queries_updated_at BEFORE UPDATE ON public.exam_cluster_queries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_cluster_status_priority ON public.exam_cluster_queries (status, priority DESC);

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'bulletin-exam-pulse';
SELECT cron.schedule('bulletin-exam-pulse', '30 5 * * *', $$
  SELECT net.http_post(
    url := 'https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/telegram-webhook?bot=bulletin',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('action','exam_pulse','trigger_token',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'article_maintenance_trigger_secret' LIMIT 1))
  );
$$);