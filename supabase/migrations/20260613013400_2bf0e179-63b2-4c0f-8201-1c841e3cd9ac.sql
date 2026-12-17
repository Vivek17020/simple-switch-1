CREATE OR REPLACE FUNCTION public.clean_web_story_slug()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  NEW.slug := regexp_replace(NEW.slug, '-[0-9]{10,}$', '');
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_web_stories_queue_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;