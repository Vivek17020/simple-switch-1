CREATE TABLE public.gsc_insights_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key text NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.gsc_insights_cache TO authenticated;
GRANT ALL ON public.gsc_insights_cache TO service_role;

ALTER TABLE public.gsc_insights_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read gsc cache"
ON public.gsc_insights_cache FOR SELECT
TO authenticated
USING (public.is_admin());

CREATE POLICY "Admins can manage gsc cache"
ON public.gsc_insights_cache FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE INDEX idx_gsc_insights_cache_expires ON public.gsc_insights_cache(expires_at);