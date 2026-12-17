GRANT SELECT (id, username, full_name, avatar_url, author_image_url, author_bio, job_title, created_at, updated_at, linkedin_url) ON public.profiles TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.public_profiles FROM anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated;