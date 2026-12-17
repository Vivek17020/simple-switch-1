DROP POLICY IF EXISTS "Admins manage explainer cluster plan" ON public.explainer_cluster_queries;
REVOKE ALL ON public.explainer_cluster_queries FROM anon, authenticated;
GRANT ALL ON public.explainer_cluster_queries TO service_role;