-- 1. exam_user_preferences
CREATE TABLE public.exam_user_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  priority integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, exam_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_user_preferences TO authenticated;
GRANT ALL ON public.exam_user_preferences TO service_role;
ALTER TABLE public.exam_user_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_user_preferences_own_all" ON public.exam_user_preferences FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_exam_user_preferences_updated_at BEFORE UPDATE ON public.exam_user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_user_preferences_user ON public.exam_user_preferences (user_id, priority);

-- 2. exam_daily_goals
CREATE TABLE public.exam_daily_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  questions_target integer NOT NULL DEFAULT 30,
  minutes_target integer NOT NULL DEFAULT 60,
  accuracy_target integer NOT NULL DEFAULT 80,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_daily_goals TO authenticated;
GRANT ALL ON public.exam_daily_goals TO service_role;
ALTER TABLE public.exam_daily_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_daily_goals_own_all" ON public.exam_daily_goals FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_exam_daily_goals_updated_at BEFORE UPDATE ON public.exam_daily_goals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. exam_daily_activity
CREATE TABLE public.exam_daily_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  activity_date date NOT NULL DEFAULT CURRENT_DATE,
  questions_answered integer NOT NULL DEFAULT 0,
  correct_answers integer NOT NULL DEFAULT 0,
  minutes_practised integer NOT NULL DEFAULT 0,
  attempts_completed integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, activity_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_daily_activity TO authenticated;
GRANT ALL ON public.exam_daily_activity TO service_role;
ALTER TABLE public.exam_daily_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_daily_activity_own_all" ON public.exam_daily_activity FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "exam_daily_activity_admin_read" ON public.exam_daily_activity FOR SELECT TO authenticated
  USING (is_admin());
CREATE TRIGGER update_exam_daily_activity_updated_at BEFORE UPDATE ON public.exam_daily_activity
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_daily_activity_date ON public.exam_daily_activity (activity_date DESC);

-- 4. exam_daily_mix_config
CREATE TABLE public.exam_daily_mix_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL DEFAULT 'default',
  is_active boolean NOT NULL DEFAULT true,
  total_questions integer NOT NULL DEFAULT 10,
  weak_topics_weight integer NOT NULL DEFAULT 5,
  mistakes_weight integer NOT NULL DEFAULT 3,
  bookmarks_weight integer NOT NULL DEFAULT 2,
  random_revision_weight integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.exam_daily_mix_config TO anon;
GRANT SELECT ON public.exam_daily_mix_config TO authenticated;
GRANT ALL ON public.exam_daily_mix_config TO service_role;
ALTER TABLE public.exam_daily_mix_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_daily_mix_config_public_read" ON public.exam_daily_mix_config FOR SELECT
  USING (true);
CREATE POLICY "exam_daily_mix_config_admin_write" ON public.exam_daily_mix_config FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());
CREATE TRIGGER update_exam_daily_mix_config_updated_at BEFORE UPDATE ON public.exam_daily_mix_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
GRANT INSERT, UPDATE, DELETE ON public.exam_daily_mix_config TO authenticated;
INSERT INTO public.exam_daily_mix_config (label, is_active) VALUES ('default', true);

-- 5. exam_funnel_events
CREATE TABLE public.exam_funnel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  session_id text NOT NULL,
  step text NOT NULL,
  exam_id uuid REFERENCES public.exam_master(id) ON DELETE SET NULL,
  article_id uuid,
  paper_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.exam_funnel_events TO anon;
GRANT INSERT, SELECT ON public.exam_funnel_events TO authenticated;
GRANT ALL ON public.exam_funnel_events TO service_role;
ALTER TABLE public.exam_funnel_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_funnel_events_insert_anyone" ON public.exam_funnel_events FOR INSERT
  WITH CHECK (user_id IS NULL OR auth.uid() = user_id);
CREATE POLICY "exam_funnel_events_admin_read" ON public.exam_funnel_events FOR SELECT TO authenticated
  USING (is_admin());
CREATE INDEX idx_exam_funnel_events_step_time ON public.exam_funnel_events (step, created_at DESC);
CREATE INDEX idx_exam_funnel_events_session ON public.exam_funnel_events (session_id);