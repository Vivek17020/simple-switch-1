-- 1. exam_settings
CREATE TABLE public.exam_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  marks_per_question numeric NOT NULL DEFAULT 1,
  negative_marking numeric NOT NULL DEFAULT 0,
  partial_marking boolean NOT NULL DEFAULT false,
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  section_timer boolean NOT NULL DEFAULT false,
  shuffle_questions boolean NOT NULL DEFAULT false,
  shuffle_options boolean NOT NULL DEFAULT false,
  passing_marks numeric,
  default_duration_minutes integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id)
);
GRANT SELECT ON public.exam_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_settings TO authenticated;
GRANT ALL ON public.exam_settings TO service_role;
ALTER TABLE public.exam_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_settings_public_read" ON public.exam_settings FOR SELECT USING (true);
CREATE POLICY "exam_settings_admin_write" ON public.exam_settings FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE TRIGGER update_exam_settings_updated_at BEFORE UPDATE ON public.exam_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. exam_attempt_meta
CREATE TABLE public.exam_attempt_meta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  exam_id uuid REFERENCES public.exam_master(id) ON DELETE SET NULL,
  mode text NOT NULL DEFAULT 'full_paper',
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  state text NOT NULL DEFAULT 'created',
  question_ids uuid[] NOT NULL DEFAULT '{}',
  started_at timestamptz,
  submitted_at timestamptz,
  device text,
  engine_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_attempt_meta TO authenticated;
GRANT ALL ON public.exam_attempt_meta TO service_role;
ALTER TABLE public.exam_attempt_meta ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_attempt_meta_own_all" ON public.exam_attempt_meta FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "exam_attempt_meta_admin_read" ON public.exam_attempt_meta FOR SELECT TO authenticated USING (is_admin());
CREATE TRIGGER update_exam_attempt_meta_updated_at BEFORE UPDATE ON public.exam_attempt_meta
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_attempt_meta_user_state ON public.exam_attempt_meta (user_id, state);

-- 3. exam_bookmarks
CREATE TABLE public.exam_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  exam_id uuid REFERENCES public.exam_master(id) ON DELETE CASCADE,
  question_id uuid REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  paper_id uuid REFERENCES public.exam_papers(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (question_id IS NOT NULL OR paper_id IS NOT NULL)
);
CREATE UNIQUE INDEX idx_exam_bookmarks_user_question ON public.exam_bookmarks (user_id, question_id) WHERE question_id IS NOT NULL;
CREATE UNIQUE INDEX idx_exam_bookmarks_user_paper ON public.exam_bookmarks (user_id, paper_id) WHERE paper_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_bookmarks TO authenticated;
GRANT ALL ON public.exam_bookmarks TO service_role;
ALTER TABLE public.exam_bookmarks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_bookmarks_own_all" ON public.exam_bookmarks FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_exam_bookmarks_updated_at BEFORE UPDATE ON public.exam_bookmarks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. exam_progress
CREATE TABLE public.exam_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  papers_attempted integer NOT NULL DEFAULT 0,
  questions_attempted integer NOT NULL DEFAULT 0,
  correct_answers integer NOT NULL DEFAULT 0,
  average_accuracy numeric NOT NULL DEFAULT 0,
  weakest_topic text,
  last_practiced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, exam_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_progress TO authenticated;
GRANT ALL ON public.exam_progress TO service_role;
ALTER TABLE public.exam_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_progress_own_all" ON public.exam_progress FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER update_exam_progress_updated_at BEFORE UPDATE ON public.exam_progress
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. Auto-save support on the existing answers table (policies + uniqueness only)
CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_user_answers_attempt_question
  ON public.exam_user_answers (attempt_id, question_id);
CREATE POLICY "exam_user_answers_own_update" ON public.exam_user_answers FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exam_attempts a WHERE a.id = exam_user_answers.attempt_id AND a.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.exam_attempts a WHERE a.id = exam_user_answers.attempt_id AND a.user_id = auth.uid()));
CREATE POLICY "exam_user_answers_own_delete" ON public.exam_user_answers FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exam_attempts a WHERE a.id = exam_user_answers.attempt_id AND a.user_id = auth.uid()));