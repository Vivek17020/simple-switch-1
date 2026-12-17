
-- 1. BLUEPRINT ITEMS
CREATE TABLE public.exam_blueprint_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_category text NOT NULL,
  exam_type text,
  slot_key text NOT NULL,
  label text NOT NULL,
  kind text NOT NULL DEFAULT 'structured',
  required boolean NOT NULL DEFAULT true,
  priority text NOT NULL DEFAULT 'P1',
  display_order integer NOT NULL DEFAULT 0,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_blueprint_kind_chk CHECK (kind IN ('structured','knowledge','utility')),
  CONSTRAINT exam_blueprint_priority_chk CHECK (priority IN ('P0','P1','P2')),
  CONSTRAINT exam_blueprint_unique UNIQUE (exam_category, exam_type, slot_key)
);
GRANT SELECT ON public.exam_blueprint_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_blueprint_items TO authenticated;
GRANT ALL ON public.exam_blueprint_items TO service_role;
ALTER TABLE public.exam_blueprint_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Blueprint is publicly readable" ON public.exam_blueprint_items FOR SELECT USING (true);
CREATE POLICY "Admins manage blueprint" ON public.exam_blueprint_items FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER trg_exam_blueprint_items_updated_at BEFORE UPDATE ON public.exam_blueprint_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. CONTENT STATUS
CREATE TABLE public.exam_content_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  slot_key text NOT NULL,
  state text NOT NULL DEFAULT 'missing',
  source text NOT NULL DEFAULT 'manual',
  quality_flag text,
  notes text,
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_content_status_state_chk CHECK (state IN ('missing','researching','draft','review','approved','published','stale','archived')),
  CONSTRAINT exam_content_status_source_chk CHECK (source IN ('manual','extracted','ai_drafted')),
  CONSTRAINT exam_content_status_unique UNIQUE (exam_id, slot_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_content_status TO authenticated;
GRANT ALL ON public.exam_content_status TO service_role;
ALTER TABLE public.exam_content_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage content status" ON public.exam_content_status FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER trg_exam_content_status_updated_at BEFORE UPDATE ON public.exam_content_status FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_content_status_exam ON public.exam_content_status(exam_id);

-- 3. FACTS
CREATE TABLE public.exam_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  slot_key text NOT NULL,
  fact_key text NOT NULL,
  label text,
  value_text text,
  value_json jsonb,
  unit text,
  cycle_year integer,
  display_order integer NOT NULL DEFAULT 0,
  source_url text,
  source_snippet text,
  retrieved_at timestamptz,
  verification_status text NOT NULL DEFAULT 'draft',
  approved_at timestamptz,
  approved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_facts_verification_chk CHECK (verification_status IN ('draft','review','approved','published','stale','archived')),
  CONSTRAINT exam_facts_unique UNIQUE (exam_id, fact_key, cycle_year)
);
GRANT SELECT ON public.exam_facts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_facts TO authenticated;
GRANT ALL ON public.exam_facts TO service_role;
ALTER TABLE public.exam_facts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Approved facts are public" ON public.exam_facts FOR SELECT USING (verification_status IN ('approved','published'));
CREATE POLICY "Admins manage facts" ON public.exam_facts FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER trg_exam_facts_updated_at BEFORE UPDATE ON public.exam_facts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_facts_exam ON public.exam_facts(exam_id);

-- 4. RESOURCES
CREATE TABLE public.exam_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  slot_key text NOT NULL,
  resource_type text NOT NULL DEFAULT 'link',
  title text NOT NULL,
  url text NOT NULL,
  description text,
  cycle_year integer,
  display_order integer NOT NULL DEFAULT 0,
  source_url text,
  source_snippet text,
  retrieved_at timestamptz,
  verification_status text NOT NULL DEFAULT 'draft',
  approved_at timestamptz,
  approved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_resources_verification_chk CHECK (verification_status IN ('draft','review','approved','published','stale','archived'))
);
GRANT SELECT ON public.exam_resources TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_resources TO authenticated;
GRANT ALL ON public.exam_resources TO service_role;
ALTER TABLE public.exam_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Approved resources are public" ON public.exam_resources FOR SELECT USING (verification_status IN ('approved','published'));
CREATE POLICY "Admins manage resources" ON public.exam_resources FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER trg_exam_resources_updated_at BEFORE UPDATE ON public.exam_resources FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_resources_exam ON public.exam_resources(exam_id);

-- 5. SOURCES (watcher config)
CREATE TABLE public.exam_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,
  strategy text NOT NULL DEFAULT 'hash',
  selector text,
  extract_config jsonb,
  priority integer NOT NULL DEFAULT 0,
  check_interval_minutes integer NOT NULL DEFAULT 1440,
  is_active boolean NOT NULL DEFAULT true,
  last_hash text,
  last_checked_at timestamptz,
  last_changed_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_sources TO authenticated;
GRANT ALL ON public.exam_sources TO service_role;
ALTER TABLE public.exam_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage exam sources" ON public.exam_sources FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER trg_exam_sources_updated_at BEFORE UPDATE ON public.exam_sources FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. REVIEW QUEUE
CREATE TABLE public.exam_review_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exam_master(id) ON DELETE CASCADE,
  source_id uuid REFERENCES public.exam_sources(id) ON DELETE SET NULL,
  slot_key text,
  target_table text NOT NULL,
  change_type text NOT NULL DEFAULT 'update',
  proposed jsonb NOT NULL DEFAULT '{}'::jsonb,
  current_value jsonb,
  diff jsonb,
  source_url text,
  source_snippet text,
  retrieved_at timestamptz,
  status text NOT NULL DEFAULT 'pending',
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_review_status_chk CHECK (status IN ('pending','approved','rejected','applied')),
  CONSTRAINT exam_review_change_chk CHECK (change_type IN ('insert','update','delete'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_review_queue TO authenticated;
GRANT ALL ON public.exam_review_queue TO service_role;
ALTER TABLE public.exam_review_queue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage review queue" ON public.exam_review_queue FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER trg_exam_review_queue_updated_at BEFORE UPDATE ON public.exam_review_queue FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_exam_review_queue_status ON public.exam_review_queue(status);
