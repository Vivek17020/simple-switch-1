-- ============ knowledge_generation_runs ============
CREATE TABLE public.knowledge_generation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  generation_type text NOT NULL CHECK (generation_type IN ('questions','article')),
  exam_category_id uuid REFERENCES public.exam_categories(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE SET NULL,
  concept_id uuid REFERENCES public.knowledge_concepts(id) ON DELETE SET NULL,
  subject text,
  question_type text,
  difficulty text,
  language text NOT NULL DEFAULT 'en',
  requested_count integer NOT NULL DEFAULT 0,
  generated_count integer NOT NULL DEFAULT 0,
  accepted_count integer NOT NULL DEFAULT 0,
  duplicate_count integer NOT NULL DEFAULT 0,
  rejected_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','completed','partial','failed')),
  model text,
  prompt_tokens integer,
  completion_tokens integer,
  source_chunk_ids uuid[] NOT NULL DEFAULT '{}',
  error_message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_generation_runs TO authenticated;
GRANT ALL ON public.knowledge_generation_runs TO service_role;
ALTER TABLE public.knowledge_generation_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage generation runs" ON public.knowledge_generation_runs
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============ knowledge_generated_questions ============
CREATE TABLE public.knowledge_generated_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_category_id uuid REFERENCES public.exam_categories(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE SET NULL,
  concept_id uuid REFERENCES public.knowledge_concepts(id) ON DELETE SET NULL,
  subject text,
  question_text text NOT NULL,
  normalized_text text NOT NULL,
  question_type text NOT NULL DEFAULT 'mcq_single'
    CHECK (question_type IN ('mcq_single','mcq_multiple','true_false','numerical')),
  options_json jsonb,
  correct_answer text,
  solution_markdown text,
  calculation_check text,
  difficulty text CHECK (difficulty IN ('easy','medium','hard')),
  language text NOT NULL DEFAULT 'en',
  origin text NOT NULL DEFAULT 'ai_derived' CHECK (origin = 'ai_derived'),
  status text NOT NULL DEFAULT 'needs_review'
    CHECK (status IN ('generated','needs_review','approved','rejected','duplicate','archived')),
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified','verified')),
  quality_score numeric,
  duplicate_of_id uuid REFERENCES public.knowledge_generated_questions(id) ON DELETE SET NULL,
  duplicate_of_source_id uuid REFERENCES public.knowledge_questions(id) ON DELETE SET NULL,
  duplicate_warning text,
  batch_key text,
  generation_run_id uuid REFERENCES public.knowledge_generation_runs(id) ON DELETE SET NULL,
  generated_by uuid,
  tenant_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_gen_questions_run ON public.knowledge_generated_questions(generation_run_id);
CREATE INDEX idx_gen_questions_scope ON public.knowledge_generated_questions(exam_category_id, chapter_id, question_type, language);
CREATE INDEX idx_gen_questions_normalized ON public.knowledge_generated_questions(normalized_text);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_generated_questions TO authenticated;
GRANT ALL ON public.knowledge_generated_questions TO service_role;
ALTER TABLE public.knowledge_generated_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage generated questions" ON public.knowledge_generated_questions
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============ knowledge_generated_question_sources ============
CREATE TABLE public.knowledge_generated_question_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  generated_question_id uuid NOT NULL REFERENCES public.knowledge_generated_questions(id) ON DELETE CASCADE,
  document_id uuid REFERENCES public.user_pdf_documents(id) ON DELETE SET NULL,
  chunk_id uuid REFERENCES public.document_embeddings(id) ON DELETE SET NULL,
  concept_id uuid REFERENCES public.knowledge_concepts(id) ON DELETE SET NULL,
  page_number integer,
  source_excerpt text,
  relevance_score numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_gen_question_sources_q ON public.knowledge_generated_question_sources(generated_question_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_generated_question_sources TO authenticated;
GRANT ALL ON public.knowledge_generated_question_sources TO service_role;
ALTER TABLE public.knowledge_generated_question_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage generated question sources" ON public.knowledge_generated_question_sources
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============ knowledge_articles ============
CREATE TABLE public.knowledge_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_category_id uuid REFERENCES public.exam_categories(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE SET NULL,
  concept_id uuid REFERENCES public.knowledge_concepts(id) ON DELETE SET NULL,
  subject text,
  title text NOT NULL,
  slug text NOT NULL,
  excerpt text,
  content_markdown text NOT NULL,
  original_generated_content text,
  seo_title text,
  seo_description text,
  language text NOT NULL DEFAULT 'en',
  origin text NOT NULL DEFAULT 'ai_derived' CHECK (origin = 'ai_derived'),
  status text NOT NULL DEFAULT 'needs_review'
    CHECK (status IN ('generated','needs_review','approved','rejected','archived')),
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified','verified')),
  quality_score numeric,
  generation_run_id uuid REFERENCES public.knowledge_generation_runs(id) ON DELETE SET NULL,
  tenant_id uuid,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_knowledge_articles_slug ON public.knowledge_articles(slug);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_articles TO authenticated;
GRANT ALL ON public.knowledge_articles TO service_role;
ALTER TABLE public.knowledge_articles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage knowledge articles" ON public.knowledge_articles
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============ knowledge_article_sources ============
CREATE TABLE public.knowledge_article_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.knowledge_articles(id) ON DELETE CASCADE,
  document_id uuid REFERENCES public.user_pdf_documents(id) ON DELETE SET NULL,
  chunk_id uuid REFERENCES public.document_embeddings(id) ON DELETE SET NULL,
  concept_id uuid REFERENCES public.knowledge_concepts(id) ON DELETE SET NULL,
  page_number integer,
  source_excerpt text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_article_sources_article ON public.knowledge_article_sources(article_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_article_sources TO authenticated;
GRANT ALL ON public.knowledge_article_sources TO service_role;
ALTER TABLE public.knowledge_article_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage article sources" ON public.knowledge_article_sources
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============ updated_at triggers ============
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_gen_runs_updated BEFORE UPDATE ON public.knowledge_generation_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_gen_questions_updated BEFORE UPDATE ON public.knowledge_generated_questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_knowledge_articles_updated BEFORE UPDATE ON public.knowledge_articles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();