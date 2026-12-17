CREATE TABLE IF NOT EXISTS public.knowledge_extraction_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.user_pdf_documents(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued',
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  total_chunks integer NOT NULL DEFAULT 0,
  processed_chunks integer NOT NULL DEFAULT 0,
  processed_chunk_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  last_processed_chunk_index integer,
  concepts_extracted integer NOT NULL DEFAULT 0,
  questions_extracted integer NOT NULL DEFAULT 0,
  duplicates_detected integer NOT NULL DEFAULT 0,
  invalid_items integer NOT NULL DEFAULT 0,
  model text,
  error_message text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.knowledge_extraction_runs TO authenticated;
GRANT ALL ON public.knowledge_extraction_runs TO service_role;

ALTER TABLE public.knowledge_extraction_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view extraction runs"
  ON public.knowledge_extraction_runs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.validate_knowledge_extraction_run()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status NOT IN ('queued','processing','completed','failed','partial') THEN
    RAISE EXCEPTION 'Invalid extraction run status: %', NEW.status;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_knowledge_extraction_run ON public.knowledge_extraction_runs;
CREATE TRIGGER validate_knowledge_extraction_run
  BEFORE INSERT OR UPDATE ON public.knowledge_extraction_runs
  FOR EACH ROW EXECUTE FUNCTION public.validate_knowledge_extraction_run();

CREATE INDEX IF NOT EXISTS knowledge_extraction_runs_document_id_idx ON public.knowledge_extraction_runs(document_id);
CREATE INDEX IF NOT EXISTS knowledge_extraction_runs_status_idx ON public.knowledge_extraction_runs(status);

CREATE INDEX IF NOT EXISTS knowledge_questions_normalized_text_idx ON public.knowledge_questions(normalized_text);
CREATE INDEX IF NOT EXISTS knowledge_questions_verification_status_idx ON public.knowledge_questions(verification_status);
CREATE INDEX IF NOT EXISTS knowledge_questions_exam_chapter_status_idx ON public.knowledge_questions(exam_category_id, chapter_id, status);
CREATE INDEX IF NOT EXISTS knowledge_concepts_exam_chapter_status_idx ON public.knowledge_concepts(exam_category_id, chapter_id, status);
CREATE INDEX IF NOT EXISTS knowledge_question_sources_document_page_idx ON public.knowledge_question_sources(document_id, page_number);