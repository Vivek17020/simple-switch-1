CREATE TABLE public.ai_article_edits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','discarded')),
  fields text[] NOT NULL DEFAULT '{}',
  previous_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  proposed_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  rationale jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_model text,
  thread_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_article_edits TO authenticated;
GRANT ALL ON public.ai_article_edits TO service_role;

ALTER TABLE public.ai_article_edits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage ai_article_edits"
ON public.ai_article_edits
FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE INDEX ai_article_edits_status_decided_idx ON public.ai_article_edits(status, decided_at DESC);
CREATE INDEX ai_article_edits_article_idx ON public.ai_article_edits(article_id);