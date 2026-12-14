CREATE OR REPLACE FUNCTION public.assign_tech_contributor()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cat_slug text; handle text; pid uuid;
BEGIN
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
  SELECT id INTO pid FROM profiles WHERE username = handle;
  IF pid IS NOT NULL THEN NEW.author_id := pid; NEW.author := handle; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_assign_tech_contributor ON public.articles;
CREATE TRIGGER trg_assign_tech_contributor BEFORE INSERT ON public.articles
FOR EACH ROW EXECUTE FUNCTION public.assign_tech_contributor();