CREATE TABLE public.school_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  class_level smallint NOT NULL,
  board text NOT NULL DEFAULT 'all',
  subject text NOT NULL DEFAULT 'general',
  resource_type text NOT NULL DEFAULT 'free_pdf',
  audience text NOT NULL DEFAULT 'student',
  file_url text,
  affiliate_url text,
  affiliate_partner text,
  image_url text,
  price_inr numeric NOT NULL DEFAULT 0,
  is_featured boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  click_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.school_resources TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_resources TO authenticated;
GRANT ALL ON public.school_resources TO service_role;
ALTER TABLE public.school_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "school_resources public read" ON public.school_resources FOR SELECT USING (is_published OR public.is_admin());
CREATE POLICY "school_resources admin write" ON public.school_resources FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE INDEX school_resources_class_idx ON public.school_resources (class_level, is_published, sort_order);

CREATE OR REPLACE FUNCTION public.validate_school_resource() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.class_level < 1 OR NEW.class_level > 12 THEN RAISE EXCEPTION 'class_level must be 1-12'; END IF;
  IF NEW.resource_type NOT IN ('free_pdf','worksheet','notes','paid_pack','book','coaching','app') THEN RAISE EXCEPTION 'invalid resource_type'; END IF;
  IF NEW.audience NOT IN ('student','parent','both') THEN RAISE EXCEPTION 'invalid audience'; END IF;
  NEW.updated_at = now();
  RETURN NEW;
END $$;
CREATE TRIGGER school_resources_validate BEFORE INSERT OR UPDATE ON public.school_resources FOR EACH ROW EXECUTE FUNCTION public.validate_school_resource();

CREATE TABLE public.school_resource_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES public.school_resources(id) ON DELETE CASCADE,
  action text NOT NULL DEFAULT 'click',
  source_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.school_resource_clicks TO anon, authenticated;
GRANT SELECT ON public.school_resource_clicks TO authenticated;
GRANT ALL ON public.school_resource_clicks TO service_role;
ALTER TABLE public.school_resource_clicks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clicks insert" ON public.school_resource_clicks FOR INSERT TO anon, authenticated WITH CHECK (action IN ('click','download') AND (source_path IS NULL OR length(source_path) < 300));
CREATE POLICY "clicks admin read" ON public.school_resource_clicks FOR SELECT TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.bump_school_resource_click() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.school_resources SET click_count = click_count + 1 WHERE id = NEW.resource_id;
  RETURN NEW;
END $$;
CREATE TRIGGER school_resource_clicks_bump AFTER INSERT ON public.school_resource_clicks FOR EACH ROW EXECUTE FUNCTION public.bump_school_resource_click();