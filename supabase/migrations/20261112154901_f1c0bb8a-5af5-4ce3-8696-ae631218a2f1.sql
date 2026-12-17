CREATE INDEX IF NOT EXISTS idx_articles_published_published_at ON public.articles (published, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_cat_pub ON public.articles (category_id, published, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_tech_published ON public.articles (published, published_at DESC) WHERE tech_meta IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_seo_automation_logs_created_at ON public.seo_automation_logs (created_at);

DELETE FROM cron.job_run_details WHERE start_time < now() - interval '14 days';
DELETE FROM public.seo_automation_logs WHERE created_at < now() - interval '30 days';

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'prune-old-logs-weekly';
SELECT cron.schedule('prune-old-logs-weekly', '0 21 * * 0', $$
  DELETE FROM cron.job_run_details WHERE start_time < now() - interval '14 days';
  DELETE FROM public.seo_automation_logs WHERE created_at < now() - interval '30 days';
$$);