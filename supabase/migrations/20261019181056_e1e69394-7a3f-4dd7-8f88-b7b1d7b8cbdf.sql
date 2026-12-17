ALTER TABLE public.articles ADD COLUMN IF NOT EXISTS tech_meta jsonb;

CREATE TABLE public.tech_cluster_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query_code text NOT NULL UNIQUE,
  phase integer NOT NULL,
  hub text NOT NULL,
  cluster text NOT NULL,
  sub_cluster text,
  target_query text NOT NULL,
  role text NOT NULL,
  search_intent text,
  content_format text NOT NULL,
  parent_query text,
  authority_angle text,
  review_cycle text,
  category_slug text,
  status text NOT NULL DEFAULT 'backlog',
  article_id uuid REFERENCES public.articles(id) ON DELETE SET NULL,
  last_error text,
  drafted_at timestamptz,
  published_at timestamptz,
  last_reviewed timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tech_cluster_queries TO authenticated;
GRANT ALL ON public.tech_cluster_queries TO service_role;
ALTER TABLE public.tech_cluster_queries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage tech cluster queries" ON public.tech_cluster_queries
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE INDEX idx_tcq_status_phase ON public.tech_cluster_queries(status, phase);
CREATE TRIGGER trg_tcq_updated BEFORE UPDATE ON public.tech_cluster_queries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();