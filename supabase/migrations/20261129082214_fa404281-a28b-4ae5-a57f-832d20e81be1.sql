REVOKE SELECT ON public.hackathon_submissions FROM anon, authenticated;
GRANT INSERT ON public.hackathon_submissions TO anon, authenticated;
GRANT ALL ON public.hackathon_submissions TO service_role;