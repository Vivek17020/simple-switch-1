GRANT SELECT, INSERT ON public.hackathon_submissions TO anon, authenticated;
GRANT ALL ON public.hackathon_submissions TO service_role;
GRANT SELECT ON public.hackathons TO anon, authenticated;
GRANT ALL ON public.hackathons TO service_role;