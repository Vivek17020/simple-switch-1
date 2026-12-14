ALTER TABLE public.knowledge_generated_questions ADD COLUMN IF NOT EXISTS quality_tier text;
ALTER TABLE public.knowledge_articles ADD COLUMN IF NOT EXISTS quality_tier text;
CREATE INDEX IF NOT EXISTS idx_kgq_status_tier ON public.knowledge_generated_questions (status, quality_tier);
CREATE INDEX IF NOT EXISTS idx_ka_status_tier ON public.knowledge_articles (status, quality_tier);