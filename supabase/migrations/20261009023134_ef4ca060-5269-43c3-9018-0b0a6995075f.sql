REVOKE ALL ON TABLE public.article_maintenance_settings FROM anon, authenticated;
REVOKE ALL ON TABLE public.article_maintenance_runs FROM anon, authenticated;
REVOKE ALL ON TABLE public.article_maintenance_revisions FROM anon, authenticated;
CREATE POLICY "Trusted server manages article maintenance settings" ON public.article_maintenance_settings FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Trusted server manages article maintenance runs" ON public.article_maintenance_runs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Trusted server manages article maintenance revisions" ON public.article_maintenance_revisions FOR ALL TO service_role USING (true) WITH CHECK (true);