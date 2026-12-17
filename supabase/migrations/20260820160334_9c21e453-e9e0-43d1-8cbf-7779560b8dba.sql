
CREATE TABLE public.exam_automation_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exam_id UUID NOT NULL UNIQUE REFERENCES public.exam_master(id) ON DELETE CASCADE,
  automation_mode TEXT NOT NULL DEFAULT 'assisted',
  operating_mode TEXT NOT NULL DEFAULT 'foundation',
  confidence_threshold NUMERIC NOT NULL DEFAULT 0.95,
  ai_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_automation_settings TO authenticated;
GRANT ALL ON public.exam_automation_settings TO service_role;
ALTER TABLE public.exam_automation_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage exam automation settings" ON public.exam_automation_settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER update_exam_automation_settings_updated_at BEFORE UPDATE ON public.exam_automation_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.exam_agent_runs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  job_key TEXT NOT NULL,
  exam_id UUID REFERENCES public.exam_master(id) ON DELETE SET NULL,
  queue_item_id UUID,
  phase TEXT NOT NULL DEFAULT 'run',
  prompt_version TEXT,
  input_summary JSONB,
  verdict TEXT,
  confidence NUMERIC,
  action TEXT,
  reason TEXT,
  tokens_used INTEGER,
  status TEXT NOT NULL DEFAULT 'ok',
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX exam_agent_runs_job_created_idx ON public.exam_agent_runs (job_key, created_at DESC);
GRANT SELECT ON public.exam_agent_runs TO authenticated;
GRANT ALL ON public.exam_agent_runs TO service_role;
ALTER TABLE public.exam_agent_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read exam agent runs" ON public.exam_agent_runs
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE TABLE public.exam_job_state (
  job_key TEXT NOT NULL PRIMARY KEY,
  lease_until TIMESTAMPTZ,
  paused BOOLEAN NOT NULL DEFAULT false,
  pause_reason TEXT,
  paused_at TIMESTAMPTZ,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_run_at TIMESTAMPTZ,
  last_result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.exam_job_state TO authenticated;
GRANT ALL ON public.exam_job_state TO service_role;
ALTER TABLE public.exam_job_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage exam job state" ON public.exam_job_state
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER update_exam_job_state_updated_at BEFORE UPDATE ON public.exam_job_state
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.exam_job_state (job_key) VALUES ('exam-source-watcher'), ('exam-curator-agent');

INSERT INTO public.exam_automation_settings (exam_id)
SELECT id FROM public.exam_master
WHERE slug IN ('ssc-cgl','ssc-chsl','ssc-gd-constable','rrb-ntpc','rrb-group-d')
ON CONFLICT (exam_id) DO NOTHING;

-- Single-flight lease acquisition for background jobs.
CREATE OR REPLACE FUNCTION public.acquire_exam_job_lease(_job_key TEXT, _lease_seconds INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  acquired BOOLEAN := false;
BEGIN
  INSERT INTO public.exam_job_state (job_key) VALUES (_job_key)
  ON CONFLICT (job_key) DO NOTHING;

  UPDATE public.exam_job_state
     SET lease_until = now() + make_interval(secs => _lease_seconds),
         last_run_at = now()
   WHERE job_key = _job_key
     AND paused = false
     AND (lease_until IS NULL OR lease_until < now())
  RETURNING true INTO acquired;

  RETURN COALESCE(acquired, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.release_exam_job_lease(_job_key TEXT, _result JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.exam_job_state
     SET lease_until = NULL,
         last_result = _result
   WHERE job_key = _job_key;
END;
$$;
