-- ExamBriefs Phase 1: fully additive. No existing table is altered.

CREATE TABLE public.exam_master (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  exam_name text NOT NULL,
  category text NOT NULL,
  organization text,
  exam_level text,
  official_url text,
  frequency text,
  mode text,
  duration_minutes integer,
  negative_marking text,
  total_marks integer,
  subjects text[] DEFAULT '{}'::text[],
  logo_url text,
  short_description text,
  theme_color text,
  priority integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  seo_title text,
  seo_description text,
  legacy_exam_list_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.exam_master TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_master TO authenticated;
GRANT ALL ON public.exam_master TO service_role;
ALTER TABLE public.exam_master ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view active exams" ON public.exam_master FOR SELECT USING (status = 'active' OR public.is_admin());
CREATE POLICY "Admins manage exams" ON public.exam_master FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER exam_master_updated_at BEFORE UPDATE ON public.exam_master FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_master_category ON public.exam_master (category);
CREATE INDEX idx_exam_master_status_priority ON public.exam_master (status, priority DESC);

CREATE TABLE public.exam_article_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  article_id uuid NOT NULL,
  content_type text NOT NULL DEFAULT 'news',
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, article_id, content_type)
);
GRANT SELECT ON public.exam_article_links TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_article_links TO authenticated;
GRANT ALL ON public.exam_article_links TO service_role;
ALTER TABLE public.exam_article_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view exam article links" ON public.exam_article_links FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.exam_master m WHERE m.id = exam_id AND m.status = 'active') OR public.is_admin()
);
CREATE POLICY "Admins manage exam article links" ON public.exam_article_links FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER exam_article_links_updated_at BEFORE UPDATE ON public.exam_article_links FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_article_links_article ON public.exam_article_links (article_id);
CREATE INDEX idx_exam_article_links_exam_type ON public.exam_article_links (exam_id, content_type);

CREATE TABLE public.exam_hub_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  section_key text NOT NULL,
  title text NOT NULL,
  content text,
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, section_key)
);
GRANT SELECT ON public.exam_hub_sections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_hub_sections TO authenticated;
GRANT ALL ON public.exam_hub_sections TO service_role;
ALTER TABLE public.exam_hub_sections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view published hub sections" ON public.exam_hub_sections FOR SELECT USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins manage hub sections" ON public.exam_hub_sections FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER exam_hub_sections_updated_at BEFORE UPDATE ON public.exam_hub_sections FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_hub_sections_exam ON public.exam_hub_sections (exam_id, display_order);

CREATE TABLE public.exam_important_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  label text NOT NULL,
  event_date date,
  date_text text,
  status text NOT NULL DEFAULT 'upcoming',
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.exam_important_dates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_important_dates TO authenticated;
GRANT ALL ON public.exam_important_dates TO service_role;
ALTER TABLE public.exam_important_dates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view important dates" ON public.exam_important_dates FOR SELECT USING (true);
CREATE POLICY "Admins manage important dates" ON public.exam_important_dates FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER exam_important_dates_updated_at BEFORE UPDATE ON public.exam_important_dates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_important_dates_exam ON public.exam_important_dates (exam_id, display_order);

CREATE TABLE public.exam_analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  stat_date date NOT NULL DEFAULT CURRENT_DATE,
  views integer NOT NULL DEFAULT 0,
  mock_attempts integer NOT NULL DEFAULT 0,
  avg_score numeric,
  most_failed_topic text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, stat_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_analytics TO authenticated;
GRANT ALL ON public.exam_analytics TO service_role;
ALTER TABLE public.exam_analytics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view exam analytics" ON public.exam_analytics FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins manage exam analytics" ON public.exam_analytics FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER exam_analytics_updated_at BEFORE UPDATE ON public.exam_analytics FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();