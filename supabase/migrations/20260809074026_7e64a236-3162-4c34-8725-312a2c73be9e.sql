ALTER TABLE public.gsc_implemented_recommendations
  ADD COLUMN IF NOT EXISTS url TEXT,
  ADD COLUMN IF NOT EXISTS recommendation_id TEXT,
  ADD COLUMN IF NOT EXISTS implemented_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS measured_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS outcome TEXT,
  ADD COLUMN IF NOT EXISTS outcome_reason TEXT,
  ADD COLUMN IF NOT EXISTS topic_cluster TEXT,
  ADD COLUMN IF NOT EXISTS before_clicks NUMERIC,
  ADD COLUMN IF NOT EXISTS before_impressions NUMERIC,
  ADD COLUMN IF NOT EXISTS before_ctr NUMERIC,
  ADD COLUMN IF NOT EXISTS before_position NUMERIC,
  ADD COLUMN IF NOT EXISTS after_clicks NUMERIC,
  ADD COLUMN IF NOT EXISTS after_impressions NUMERIC,
  ADD COLUMN IF NOT EXISTS after_ctr NUMERIC,
  ADD COLUMN IF NOT EXISTS after_position NUMERIC;

CREATE TABLE IF NOT EXISTS public.seo_topic_clusters (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cluster_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  silo TEXT NOT NULL DEFAULT 'general',
  slug_prefixes TEXT[] NOT NULL DEFAULT '{}',
  category_ids UUID[] NOT NULL DEFAULT '{}',
  keywords TEXT[] NOT NULL DEFAULT '{}',
  priority INTEGER NOT NULL DEFAULT 100,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.seo_topic_clusters TO authenticated;
GRANT ALL ON public.seo_topic_clusters TO service_role;
ALTER TABLE public.seo_topic_clusters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage topic clusters" ON public.seo_topic_clusters;
CREATE POLICY "Admins manage topic clusters" ON public.seo_topic_clusters
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.seo_url_index_status (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  article_id UUID,
  state TEXT NOT NULL DEFAULT 'UNKNOWN',
  verdict TEXT,
  coverage_state TEXT,
  robots_txt_state TEXT,
  indexing_state TEXT,
  page_fetch_state TEXT,
  user_canonical TEXT,
  google_canonical TEXT,
  last_crawl_time TIMESTAMPTZ,
  raw JSONB,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS seo_url_index_status_checked_idx ON public.seo_url_index_status (checked_at DESC);
CREATE INDEX IF NOT EXISTS seo_url_index_status_state_idx ON public.seo_url_index_status (state);

GRANT SELECT ON public.seo_url_index_status TO authenticated;
GRANT ALL ON public.seo_url_index_status TO service_role;
ALTER TABLE public.seo_url_index_status ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read url index status" ON public.seo_url_index_status;
CREATE POLICY "Admins read url index status" ON public.seo_url_index_status
  FOR SELECT TO authenticated USING (public.is_admin());

DROP TRIGGER IF EXISTS update_seo_topic_clusters_updated_at ON public.seo_topic_clusters;
CREATE TRIGGER update_seo_topic_clusters_updated_at
  BEFORE UPDATE ON public.seo_topic_clusters
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();