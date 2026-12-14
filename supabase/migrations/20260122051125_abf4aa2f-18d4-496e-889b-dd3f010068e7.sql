-- Remove 13-digit timestamps from existing web story slugs
-- This fixes 404 errors in Google Search Console
UPDATE public.web_stories 
SET slug = regexp_replace(slug, '-[0-9]{13}$', '')
WHERE slug ~ '-[0-9]{13}$';