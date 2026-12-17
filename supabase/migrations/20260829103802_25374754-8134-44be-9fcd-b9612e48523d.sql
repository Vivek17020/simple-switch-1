-- 1. Content revisions audit table
CREATE TABLE public.knowledge_content_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('generated_question','article')),
  content_id uuid NOT NULL,
  revision_number integer NOT NULL DEFAULT 1,
  previous_content jsonb,
  new_content jsonb,
  changed_by uuid,
  change_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.knowledge_content_revisions TO authenticated;
GRANT ALL ON public.knowledge_content_revisions TO service_role;

ALTER TABLE public.knowledge_content_revisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage content revisions"
ON public.knowledge_content_revisions FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE INDEX idx_kcr_content ON public.knowledge_content_revisions(content_type, content_id, revision_number DESC);

-- 2. QA reviews (checklist state)
CREATE TABLE public.knowledge_qa_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('generated_question','article')),
  content_id uuid NOT NULL,
  checklist jsonb NOT NULL DEFAULT '{}'::jsonb,
  reviewer_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (content_type, content_id)
);

GRANT SELECT, INSERT, UPDATE ON public.knowledge_qa_reviews TO authenticated;
GRANT ALL ON public.knowledge_qa_reviews TO service_role;

ALTER TABLE public.knowledge_qa_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage qa reviews"
ON public.knowledge_qa_reviews FOR ALL TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TRIGGER trg_kqr_updated_at
BEFORE UPDATE ON public.knowledge_qa_reviews
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Publication readiness metadata
ALTER TABLE public.knowledge_generated_questions
  ADD COLUMN publication_status text NOT NULL DEFAULT 'not_ready'
    CHECK (publication_status IN ('not_ready','ready','published')),
  ADD COLUMN qa_score integer CHECK (qa_score IS NULL OR (qa_score >= 0 AND qa_score <= 100)),
  ADD COLUMN qa_issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN publication_ready_at timestamptz,
  ADD COLUMN publication_ready_by uuid;

ALTER TABLE public.knowledge_articles
  ADD COLUMN publication_status text NOT NULL DEFAULT 'not_ready'
    CHECK (publication_status IN ('not_ready','ready','published')),
  ADD COLUMN qa_score integer CHECK (qa_score IS NULL OR (qa_score >= 0 AND qa_score <= 100)),
  ADD COLUMN qa_issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN publication_ready_at timestamptz,
  ADD COLUMN publication_ready_by uuid;

-- 4. Guard: publication_status can only be 'ready' when approved + verified
CREATE OR REPLACE FUNCTION public.enforce_publication_readiness()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.publication_status = 'ready'
     AND (NEW.status IS DISTINCT FROM 'approved' OR NEW.verification_status IS DISTINCT FROM 'verified') THEN
    RAISE EXCEPTION 'Publication readiness requires status=approved and verification_status=verified';
  END IF;

  IF NEW.publication_status = 'ready' AND NEW.publication_ready_at IS NULL THEN
    NEW.publication_ready_at := now();
  END IF;

  IF NEW.publication_status <> 'ready' THEN
    NEW.publication_ready_at := NULL;
    NEW.publication_ready_by := NULL;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_kgq_publication_readiness
BEFORE INSERT OR UPDATE ON public.knowledge_generated_questions
FOR EACH ROW EXECUTE FUNCTION public.enforce_publication_readiness();

CREATE TRIGGER trg_ka_publication_readiness
BEFORE INSERT OR UPDATE ON public.knowledge_articles
FOR EACH ROW EXECUTE FUNCTION public.enforce_publication_readiness();