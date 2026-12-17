-- =========================================================
-- AI Knowledge Engine — Phase 1: additive schema foundation
-- =========================================================

-- ---------- 1. Extend existing tables (additive only) ----------

ALTER TABLE public.chapters_and_topics
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text,
  ADD COLUMN IF NOT EXISTS source_document_id uuid;

ALTER TABLE public.pyq_questions
  ADD COLUMN IF NOT EXISTS knowledge_question_id uuid,
  ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'source',
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';

ALTER TABLE public.user_pdf_documents
  ADD COLUMN IF NOT EXISTS ownership_type text NOT NULL DEFAULT 'student',
  ADD COLUMN IF NOT EXISTS exam_category_id uuid REFERENCES public.exam_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS page_count integer,
  ADD COLUMN IF NOT EXISTS extraction_tier text,
  ADD COLUMN IF NOT EXISTS processing_error text,
  ADD COLUMN IF NOT EXISTS tenant_id uuid,
  ADD COLUMN IF NOT EXISTS uploaded_by_admin uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.user_pdf_documents
  DROP CONSTRAINT IF EXISTS user_pdf_documents_ownership_type_check;
ALTER TABLE public.user_pdf_documents
  ADD CONSTRAINT user_pdf_documents_ownership_type_check
  CHECK (ownership_type IN ('student', 'admin_corpus'));

ALTER TABLE public.document_embeddings
  ADD COLUMN IF NOT EXISTS document_id uuid REFERENCES public.user_pdf_documents(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS exam_category_id uuid REFERENCES public.exam_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS page_number integer,
  ADD COLUMN IF NOT EXISTS chunk_index integer,
  ADD COLUMN IF NOT EXISTS token_count integer,
  ADD COLUMN IF NOT EXISTS content_type text NOT NULL DEFAULT 'source',
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS tenant_id uuid;

ALTER TABLE public.document_embeddings
  DROP CONSTRAINT IF EXISTS document_embeddings_visibility_check;
ALTER TABLE public.document_embeddings
  ADD CONSTRAINT document_embeddings_visibility_check
  CHECK (visibility IN ('private', 'public'));

ALTER TABLE public.chapters_and_topics
  DROP CONSTRAINT IF EXISTS chapters_and_topics_source_document_id_fkey;
ALTER TABLE public.chapters_and_topics
  ADD CONSTRAINT chapters_and_topics_source_document_id_fkey
  FOREIGN KEY (source_document_id) REFERENCES public.user_pdf_documents(id) ON DELETE SET NULL;

ALTER TABLE public.pyq_questions
  DROP CONSTRAINT IF EXISTS pyq_questions_origin_check;
ALTER TABLE public.pyq_questions
  ADD CONSTRAINT pyq_questions_origin_check
  CHECK (origin IN ('source', 'ai_derived', 'student', 'manual'));

-- ---------- 2. New tables ----------

CREATE TABLE IF NOT EXISTS public.knowledge_concepts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_category_id uuid NOT NULL REFERENCES public.exam_categories(id) ON DELETE CASCADE,
  chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE SET NULL,
  parent_id uuid REFERENCES public.knowledge_concepts(id) ON DELETE SET NULL,
  subject text,
  name text NOT NULL,
  slug text NOT NULL,
  kind text NOT NULL DEFAULT 'concept' CHECK (kind IN ('topic','concept','formula','definition')),
  description_markdown text,
  latex text,
  language text NOT NULL DEFAULT 'en',
  origin text NOT NULL DEFAULT 'source' CHECK (origin IN ('source','ai_derived','student','manual')),
  status text NOT NULL DEFAULT 'needs_review',
  verification_status text NOT NULL DEFAULT 'unverified',
  is_published boolean NOT NULL DEFAULT false,
  source_document_id uuid REFERENCES public.user_pdf_documents(id) ON DELETE SET NULL,
  source_page integer,
  source_excerpt text,
  tenant_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.knowledge_concepts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_concepts TO authenticated;
GRANT ALL ON public.knowledge_concepts TO service_role;
ALTER TABLE public.knowledge_concepts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read published verified concepts"
  ON public.knowledge_concepts FOR SELECT
  TO anon, authenticated
  USING (
    is_published = true
    AND status = 'published'
    AND verification_status = 'verified'
    AND origin <> 'student'
    AND language = 'en'
    AND tenant_id IS NULL
  );

CREATE POLICY "Admins manage concepts"
  ON public.knowledge_concepts FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Service role manages concepts"
  ON public.knowledge_concepts FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.knowledge_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_category_id uuid NOT NULL REFERENCES public.exam_categories(id) ON DELETE CASCADE,
  chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE SET NULL,
  concept_id uuid REFERENCES public.knowledge_concepts(id) ON DELETE SET NULL,
  subject text,
  question_text text NOT NULL,
  normalized_text text,
  question_type text NOT NULL DEFAULT 'mcq',
  options_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  correct_answer text,
  solution_markdown text,
  difficulty text NOT NULL DEFAULT 'Medium',
  exam_year integer,
  origin text NOT NULL DEFAULT 'source' CHECK (origin IN ('source','ai_derived','student','manual')),
  status text NOT NULL DEFAULT 'needs_review',
  quality_score numeric,
  verification_status text NOT NULL DEFAULT 'unverified',
  language text NOT NULL DEFAULT 'en',
  slug text,
  canonical_url text,
  seo_title text,
  seo_description text,
  is_indexable boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  duplicate_of_id uuid REFERENCES public.knowledge_questions(id) ON DELETE SET NULL,
  tenant_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.knowledge_questions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_questions TO authenticated;
GRANT ALL ON public.knowledge_questions TO service_role;
ALTER TABLE public.knowledge_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read published verified questions"
  ON public.knowledge_questions FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    AND verification_status = 'verified'
    AND origin <> 'student'
    AND language = 'en'
    AND tenant_id IS NULL
  );

CREATE POLICY "Admins manage knowledge questions"
  ON public.knowledge_questions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Service role manages knowledge questions"
  ON public.knowledge_questions FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.knowledge_question_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.knowledge_questions(id) ON DELETE CASCADE,
  document_id uuid REFERENCES public.user_pdf_documents(id) ON DELETE SET NULL,
  page_number integer,
  chunk_id uuid REFERENCES public.document_embeddings(id) ON DELETE SET NULL,
  source_excerpt text,
  extraction_confidence numeric,
  extracted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_question_sources TO authenticated;
GRANT ALL ON public.knowledge_question_sources TO service_role;
ALTER TABLE public.knowledge_question_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage question sources"
  ON public.knowledge_question_sources FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Service role manages question sources"
  ON public.knowledge_question_sources FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

-- ---------- 3. Late FK from pyq_questions to canonical questions ----------

ALTER TABLE public.pyq_questions
  DROP CONSTRAINT IF EXISTS pyq_questions_knowledge_question_id_fkey;
ALTER TABLE public.pyq_questions
  ADD CONSTRAINT pyq_questions_knowledge_question_id_fkey
  FOREIGN KEY (knowledge_question_id) REFERENCES public.knowledge_questions(id) ON DELETE SET NULL;

-- ---------- 4. Admin policy for admin-corpus documents ----------

CREATE POLICY "Admins manage admin corpus documents"
  ON public.user_pdf_documents FOR ALL
  TO authenticated
  USING (ownership_type = 'admin_corpus' AND public.is_admin())
  WITH CHECK (ownership_type = 'admin_corpus' AND public.is_admin());

-- ---------- 5. Triggers ----------

CREATE TRIGGER update_knowledge_concepts_updated_at
  BEFORE UPDATE ON public.knowledge_concepts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_knowledge_questions_updated_at
  BEFORE UPDATE ON public.knowledge_questions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_knowledge_question_sources_updated_at
  BEFORE UPDATE ON public.knowledge_question_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_user_pdf_documents_updated_at
  BEFORE UPDATE ON public.user_pdf_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.validate_knowledge_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status NOT IN (
    'uploaded','processing','extracted','normalized','needs_review',
    'approved','published','rejected','duplicate','archived'
  ) THEN
    RAISE EXCEPTION 'Invalid status: %', NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_knowledge_concepts_status
  BEFORE INSERT OR UPDATE ON public.knowledge_concepts
  FOR EACH ROW EXECUTE FUNCTION public.validate_knowledge_status();

CREATE TRIGGER validate_knowledge_questions_status
  BEFORE INSERT OR UPDATE ON public.knowledge_questions
  FOR EACH ROW EXECUTE FUNCTION public.validate_knowledge_status();

CREATE OR REPLACE FUNCTION public.enforce_knowledge_publish_gate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  gate_ok boolean;
BEGIN
  gate_ok := (NEW.status = 'published'
              AND NEW.verification_status = 'verified'
              AND NEW.origin <> 'student');

  IF NOT gate_ok THEN
    IF TG_TABLE_NAME = 'knowledge_questions' THEN
      NEW.is_indexable := false;
    ELSE
      NEW.is_published := false;
    END IF;
    NEW.published_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

ALTER TABLE public.knowledge_concepts ADD COLUMN IF NOT EXISTS published_at timestamptz;

CREATE TRIGGER enforce_publish_gate_knowledge_questions
  BEFORE INSERT OR UPDATE ON public.knowledge_questions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_knowledge_publish_gate();

CREATE TRIGGER enforce_publish_gate_knowledge_concepts
  BEFORE INSERT OR UPDATE ON public.knowledge_concepts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_knowledge_publish_gate();

-- ---------- 6. Indexes ----------

CREATE INDEX IF NOT EXISTS idx_document_embeddings_document_id ON public.document_embeddings(document_id);
CREATE INDEX IF NOT EXISTS idx_document_embeddings_exam_visibility ON public.document_embeddings(exam_category_id, visibility);
CREATE INDEX IF NOT EXISTS idx_document_embeddings_user_id ON public.document_embeddings(user_id);

CREATE INDEX IF NOT EXISTS idx_knowledge_questions_status_indexable ON public.knowledge_questions(status, is_indexable);
CREATE INDEX IF NOT EXISTS idx_knowledge_questions_chapter ON public.knowledge_questions(chapter_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_questions_concept ON public.knowledge_questions(concept_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_knowledge_questions_slug
  ON public.knowledge_questions(exam_category_id, slug, language) WHERE slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_knowledge_question_sources_question ON public.knowledge_question_sources(question_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_question_sources_doc_page ON public.knowledge_question_sources(document_id, page_number);
CREATE UNIQUE INDEX IF NOT EXISTS uq_knowledge_question_sources_occurrence
  ON public.knowledge_question_sources(question_id, document_id, page_number, chunk_id)
  WHERE chunk_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_knowledge_concepts_slug
  ON public.knowledge_concepts(exam_category_id, slug, language);
CREATE INDEX IF NOT EXISTS idx_knowledge_concepts_chapter ON public.knowledge_concepts(chapter_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_concepts_parent ON public.knowledge_concepts(parent_id);
CREATE INDEX IF NOT EXISTS idx_user_pdf_documents_ownership ON public.user_pdf_documents(ownership_type);