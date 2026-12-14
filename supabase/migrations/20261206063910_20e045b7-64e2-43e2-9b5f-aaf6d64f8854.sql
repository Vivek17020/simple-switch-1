ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS linkedin_url text;
CREATE OR REPLACE VIEW public.public_profiles AS SELECT id, username, full_name, avatar_url, author_image_url, author_bio, job_title, created_at, updated_at, linkedin_url FROM public.profiles WHERE EXISTS (SELECT 1 FROM public.articles WHERE articles.author_id = profiles.id AND articles.published = true);
CREATE OR REPLACE FUNCTION public.assign_tech_contributor() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $function$
DECLARE cat_slug text; handle text; pid uuid; display_name text;
BEGIN
  IF NEW.tech_meta IS NOT NULL THEN
    SELECT id, full_name INTO pid, display_name FROM public.profiles WHERE id='99b9e459-3b41-430f-a89f-62d9cf971199';
    IF pid IS NULL THEN RAISE EXCEPTION 'Technology publishing author is missing'; END IF;
    NEW.author_id := pid; NEW.author := display_name; RETURN NEW;
  END IF;
  IF NEW.category_id IS NULL THEN RETURN NEW; END IF;
  SELECT slug INTO cat_slug FROM categories WHERE id = NEW.category_id;
  handle := CASE
    WHEN cat_slug IN ('cloud-ai','automation-dev') THEN 'arjun134143'
    WHEN cat_slug = 'machine-learning' THEN 'rohan492104'
    WHEN cat_slug IN ('apps','gadgets') THEN 'priya771920'
    WHEN cat_slug IN ('cybersecurity','iot-edge') THEN 'vikram50218'
    WHEN cat_slug = 'technology' THEN 'neha310942'
    WHEN cat_slug IN ('ai','emerging-tech') THEN 'aditya66201'
    ELSE NULL END;
  IF handle IS NULL THEN RETURN NEW; END IF;
  SELECT id, full_name INTO pid, display_name FROM profiles WHERE username = handle;
  IF pid IS NOT NULL THEN NEW.author_id := pid; NEW.author := CASE WHEN handle='aditya66201' THEN COALESCE(display_name,handle) ELSE handle END; END IF;
  RETURN NEW;
END $function$;