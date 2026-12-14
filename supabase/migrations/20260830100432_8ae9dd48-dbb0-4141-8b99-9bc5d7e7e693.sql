ALTER TABLE public.knowledge_generation_runs
  ADD COLUMN IF NOT EXISTS request_fingerprint text,
  ADD COLUMN IF NOT EXISTS retry_of_run_id uuid REFERENCES public.knowledge_generation_runs(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS knowledge_generation_runs_active_fingerprint_idx
  ON public.knowledge_generation_runs (request_fingerprint)
  WHERE status IN ('queued', 'processing') AND request_fingerprint IS NOT NULL;

CREATE INDEX IF NOT EXISTS knowledge_generation_runs_retry_of_idx
  ON public.knowledge_generation_runs (retry_of_run_id);