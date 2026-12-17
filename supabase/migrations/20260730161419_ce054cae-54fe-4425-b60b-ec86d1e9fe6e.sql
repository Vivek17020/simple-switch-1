
-- 1) Hide commenter emails from public/authenticated readers (column-level security)
REVOKE SELECT ON public.comments FROM anon, authenticated;
GRANT SELECT (id, article_id, user_id, author_name, content, is_approved, created_at, updated_at)
  ON public.comments TO anon, authenticated;
GRANT ALL ON public.comments TO service_role;

-- 2) Hide author emails from public profile reads (column-level security)
REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, username, full_name, avatar_url, role, bio, job_title, author_bio, author_image_url, created_at, updated_at)
  ON public.profiles TO anon, authenticated;
GRANT ALL ON public.profiles TO service_role;

-- Owners/admins can still read their own email through a security-definer helper
CREATE OR REPLACE FUNCTION public.get_own_profile_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p.email FROM public.profiles p WHERE p.id = auth.uid();
$$;
GRANT EXECUTE ON FUNCTION public.get_own_profile_email() TO authenticated;

-- 3) user_analytics: hard-deny reads for anyone who is not an admin
REVOKE SELECT ON public.user_analytics FROM anon;
DROP POLICY IF EXISTS analytics_deny_non_admin_select ON public.user_analytics;
CREATE POLICY analytics_deny_non_admin_select
  ON public.user_analytics
  AS RESTRICTIVE
  FOR SELECT
  TO public
  USING (public.get_current_user_role() = 'admin');

DROP POLICY IF EXISTS analytics_insert_tracking ON public.user_analytics;
CREATE POLICY analytics_insert_tracking
  ON public.user_analytics
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- 4) Replace overly permissive (always-true) write policies
DROP POLICY IF EXISTS "System can manage web stories queue" ON public.web_stories_queue;
CREATE POLICY web_stories_queue_admin_manage
  ON public.web_stories_queue
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
CREATE POLICY web_stories_queue_service_manage
  ON public.web_stories_queue
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS push_subscriptions_delete_by_endpoint ON public.push_subscriptions;
CREATE POLICY push_subscriptions_delete_own
  ON public.push_subscriptions
  FOR DELETE
  TO anon, authenticated
  USING (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS push_subscriptions_insert_public ON public.push_subscriptions;
CREATE POLICY push_subscriptions_insert_own
  ON public.push_subscriptions
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS monetization_analytics_insert ON public.monetization_analytics;
CREATE POLICY monetization_analytics_insert
  ON public.monetization_analytics
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "Anyone can insert newsletter preferences" ON public.newsletter_preferences;
CREATE POLICY newsletter_preferences_insert
  ON public.newsletter_preferences
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS system_insert_audit_logs ON public.security_audit_log;
CREATE POLICY security_audit_log_insert
  ON public.security_audit_log
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "Anyone can insert web stories analytics" ON public.web_stories_analytics;
CREATE POLICY web_stories_analytics_insert
  ON public.web_stories_analytics
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS seo_audit_reports_system_insert ON public.seo_audit_reports;
CREATE POLICY seo_audit_reports_admin_insert
  ON public.seo_audit_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS seo_verification_system_insert ON public.seo_autofix_verification;
CREATE POLICY seo_verification_admin_insert
  ON public.seo_autofix_verification
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "System can insert SEO logs" ON public.seo_automation_logs;
CREATE POLICY seo_automation_logs_admin_insert
  ON public.seo_automation_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS seo_health_system_insert ON public.seo_health_log;
CREATE POLICY seo_health_admin_insert
  ON public.seo_health_log
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());
