CREATE TABLE public.daily_mix_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curated_date date NOT NULL,
  quiz_id uuid REFERENCES public.upsc_quizzes(id) ON DELETE SET NULL,
  flashcard_ids uuid[] NOT NULL DEFAULT '{}',
  question_keys text[] NOT NULL DEFAULT '{}',
  breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'staged',
  chat_id bigint,
  bot_message_id bigint,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.daily_mix_logs TO authenticated;
GRANT ALL ON public.daily_mix_logs TO service_role;
ALTER TABLE public.daily_mix_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view daily mix logs" ON public.daily_mix_logs FOR SELECT TO authenticated USING (public.is_admin());
CREATE INDEX idx_daily_mix_logs_date ON public.daily_mix_logs (curated_date DESC);
CREATE TRIGGER daily_mix_logs_updated_at BEFORE UPDATE ON public.daily_mix_logs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();