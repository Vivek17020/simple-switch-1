ALTER TABLE public.exam_papers
  ADD COLUMN IF NOT EXISTS paper_type text NOT NULL DEFAULT 'pyq',
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS duration_minutes integer,
  ADD COLUMN IF NOT EXISTS marks_per_question numeric,
  ADD COLUMN IF NOT EXISTS negative_marking numeric,
  ADD COLUMN IF NOT EXISTS answer_key_url text,
  ADD COLUMN IF NOT EXISTS parse_error text,
  ADD COLUMN IF NOT EXISTS parse_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Existing papers were already student-visible, keep them that way.
UPDATE public.exam_papers SET status = 'published' WHERE status = 'draft';

ALTER TABLE public.exam_questions
  ADD COLUMN IF NOT EXISTS validation_flags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS extraction_confidence numeric,
  ADD COLUMN IF NOT EXISTS marks numeric;

CREATE INDEX IF NOT EXISTS exam_papers_type_status_idx ON public.exam_papers (paper_type, status);
CREATE INDEX IF NOT EXISTS exam_questions_paper_status_idx ON public.exam_questions (paper_id, status);

GRANT SELECT ON public.exam_papers TO anon, authenticated;
GRANT SELECT ON public.exam_questions TO anon, authenticated;
GRANT ALL ON public.exam_papers TO service_role;
GRANT ALL ON public.exam_questions TO service_role;

-- Public reads: approved questions on published papers only.
DROP POLICY IF EXISTS "Approved questions on published papers are viewable" ON public.exam_questions;
CREATE POLICY "Approved questions on published papers are viewable"
ON public.exam_questions FOR SELECT
USING (
  status = 'approved'
  AND EXISTS (
    SELECT 1 FROM public.exam_papers p
    WHERE p.id = exam_questions.paper_id AND p.status = 'published'
  )
);

DROP POLICY IF EXISTS "Published papers are viewable" ON public.exam_papers;
CREATE POLICY "Published papers are viewable"
ON public.exam_papers FOR SELECT
USING (status = 'published' OR public.is_admin());