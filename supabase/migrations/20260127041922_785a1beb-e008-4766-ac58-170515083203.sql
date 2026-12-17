-- Fix the remaining web story with timestamp in slug
UPDATE public.web_stories 
SET slug = regexp_replace(slug, '-[0-9]{10,}$', '')
WHERE slug ~ '-[0-9]{10,}$';

-- Also ensure any future entries are clean by adding a trigger
CREATE OR REPLACE FUNCTION clean_web_story_slug()
RETURNS TRIGGER AS $$
BEGIN
  -- Remove any trailing timestamp (10+ digits)
  NEW.slug := regexp_replace(NEW.slug, '-[0-9]{10,}$', '');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS clean_web_story_slug_trigger ON web_stories;

CREATE TRIGGER clean_web_story_slug_trigger
BEFORE INSERT OR UPDATE ON web_stories
FOR EACH ROW
EXECUTE FUNCTION clean_web_story_slug();