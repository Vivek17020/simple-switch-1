CREATE TABLE public.article_maintenance_settings (setting_key text PRIMARY KEY DEFAULT 'default' CHECK (setting_key = 'default'), selected_gsc_site_url text NOT NULL, enabled boolean NOT NULL DEFAULT true, paused boolean NOT NULL DEFAULT false, pause_reason text, last_run_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.article_maintenance_settings TO service_role;
ALTER TABLE public.article_maintenance_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.article_maintenance_runs (run_date date PRIMARY KEY, status text NOT NULL DEFAULT 'started', detail jsonb NOT NULL DEFAULT '{}'::jsonb, started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz);
GRANT ALL ON public.article_maintenance_runs TO service_role;
ALTER TABLE public.article_maintenance_runs ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.article_maintenance_revisions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE, telegram_post_id uuid, prior_title text NOT NULL, prior_meta_title text, prior_meta_description text, prior_content text NOT NULL, prior_faq_schema jsonb, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.article_maintenance_revisions TO service_role;
ALTER TABLE public.article_maintenance_revisions ENABLE ROW LEVEL SECURITY;

INSERT INTO public.article_maintenance_settings (setting_key, selected_gsc_site_url, enabled)
VALUES ('default', 'sc-domain:thebulletinbriefs.in', true)
ON CONFLICT (setting_key) DO UPDATE SET selected_gsc_site_url = EXCLUDED.selected_gsc_site_url, enabled = true, updated_at = now();

SELECT vault.create_secret(encode(gen_random_bytes(32), 'hex'), 'article_maintenance_trigger_secret', 'Secret used only by the daily article maintenance schedule');

CREATE OR REPLACE FUNCTION public.verify_article_maintenance_trigger(candidate text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, vault
AS $$
  SELECT candidate IS NOT NULL
    AND candidate = (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'article_maintenance_trigger_secret' LIMIT 1);
$$;
REVOKE ALL ON FUNCTION public.verify_article_maintenance_trigger(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_article_maintenance_trigger(text) TO service_role;