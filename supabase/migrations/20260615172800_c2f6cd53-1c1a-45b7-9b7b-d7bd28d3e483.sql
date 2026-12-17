
ALTER TABLE public.private_jobs
  ADD COLUMN IF NOT EXISTS posted_to_twitter_at timestamptz,
  ADD COLUMN IF NOT EXISTS twitter_post_id text;

CREATE TABLE IF NOT EXISTS public.twitter_post_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES public.private_jobs(id) ON DELETE SET NULL,
  tweet_id text,
  caption text,
  hashtags text[],
  status text NOT NULL DEFAULT 'pending',
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.twitter_post_log TO authenticated;
GRANT ALL ON public.twitter_post_log TO service_role;

ALTER TABLE public.twitter_post_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view twitter post log"
  ON public.twitter_post_log FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert twitter post log"
  ON public.twitter_post_log FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());
