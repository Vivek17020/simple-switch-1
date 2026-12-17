REVOKE ALL ON TABLE public.hackathons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.hackathons TO anon, authenticated;
GRANT ALL ON TABLE public.hackathons TO service_role;

REVOKE ALL ON TABLE public.hackathon_submissions FROM PUBLIC, anon, authenticated;
GRANT INSERT (submitted_by_name, submitted_by_email, submitted_by_role, organizer_name, official_url, source_url, event_data) ON TABLE public.hackathon_submissions TO anon, authenticated;
GRANT ALL ON TABLE public.hackathon_submissions TO service_role;