ALTER TABLE public.private_jobs
  ADD COLUMN IF NOT EXISTS posted_to_linkedin_at timestamptz,
  ADD COLUMN IF NOT EXISTS linkedin_post_urn text;

CREATE TABLE IF NOT EXISTS public.linkedin_post_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES public.private_jobs(id) ON DELETE SET NULL,
  post_urn text,
  caption text,
  hashtags text[],
  status text NOT NULL DEFAULT 'pending',
  error text,
  posted_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.linkedin_post_log TO authenticated;
GRANT ALL ON public.linkedin_post_log TO service_role;

ALTER TABLE public.linkedin_post_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read linkedin post log"
ON public.linkedin_post_log
FOR SELECT
TO authenticated
USING (public.get_current_user_role() = 'admin');

CREATE TABLE IF NOT EXISTS public.linkedin_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_sub text NOT NULL,
  member_urn text NOT NULL,
  name text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.linkedin_config TO authenticated;
GRANT ALL ON public.linkedin_config TO service_role;

ALTER TABLE public.linkedin_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read linkedin config"
ON public.linkedin_config
FOR SELECT
TO authenticated
USING (public.get_current_user_role() = 'admin');

CREATE INDEX IF NOT EXISTS idx_private_jobs_posted_linkedin
  ON public.private_jobs(posted_to_linkedin_at)
  WHERE posted_to_linkedin_at IS NULL;