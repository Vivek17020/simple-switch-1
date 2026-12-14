ALTER TABLE public.knowledge_generated_questions
  ADD COLUMN IF NOT EXISTS source_document_id uuid,
  ADD COLUMN IF NOT EXISTS source_chunk_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS explanation_markdown text,
  ADD COLUMN IF NOT EXISTS grounding_score numeric,
  ADD COLUMN IF NOT EXISTS generation_confidence numeric,
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text,
  ADD COLUMN IF NOT EXISTS is_indexable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS canonical_url text;

ALTER TABLE public.knowledge_articles
  ADD COLUMN IF NOT EXISTS source_document_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source_chunk_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS grounding_score numeric,
  ADD COLUMN IF NOT EXISTS generation_confidence numeric,
  ADD COLUMN IF NOT EXISTS is_indexable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS canonical_url text;

ALTER TABLE public.knowledge_generated_question_sources
  ADD COLUMN IF NOT EXISTS grounding_confidence numeric;

ALTER TABLE public.knowledge_generation_runs
  ADD COLUMN IF NOT EXISTS document_id uuid,
  ADD COLUMN IF NOT EXISTS prompt_version text,
  ADD COLUMN IF NOT EXISTS processed_source_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_length integer;

CREATE UNIQUE INDEX IF NOT EXISTS knowledge_generated_questions_identity_idx
  ON public.knowledge_generated_questions (normalized_text, language, exam_category_id)
  WHERE exam_category_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS knowledge_generated_questions_identity_noexam_idx
  ON public.knowledge_generated_questions (normalized_text, language)
  WHERE exam_category_id IS NULL;