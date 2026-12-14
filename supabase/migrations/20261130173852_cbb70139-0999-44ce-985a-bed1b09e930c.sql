REVOKE ALL PRIVILEGES ON TABLE public.event_countries, public.event_cities, public.global_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.event_countries, public.event_cities, public.global_events TO anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.event_countries, public.event_cities, public.global_events TO service_role;