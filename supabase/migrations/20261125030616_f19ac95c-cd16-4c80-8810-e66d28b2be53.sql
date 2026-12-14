CREATE TABLE public.hackathons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  series_key text,
  edition_label text,
  title text NOT NULL,
  tagline text,
  short_description text NOT NULL DEFAULT '',
  full_description text NOT NULL DEFAULT '',
  editorial_intro text,
  organizer_name text NOT NULL,
  organizer_type text NOT NULL DEFAULT 'other' CHECK (organizer_type IN ('government', 'education', 'company', 'community', 'other')),
  organizer_url text,
  source_platform text,
  source_url text,
  official_url text NOT NULL,
  registration_opens_at timestamptz,
  registration_deadline timestamptz,
  event_start_date timestamptz,
  event_end_date timestamptz,
  mode text NOT NULL DEFAULT 'online' CHECK (mode IN ('online', 'in_person', 'hybrid')),
  city text,
  city_slug text,
  state text,
  state_slug text,
  venue_name text,
  online_url text,
  tech_themes text[] NOT NULL DEFAULT '{}',
  tech_stack text[] NOT NULL DEFAULT '{}',
  eligibility_type text NOT NULL DEFAULT 'open_to_all' CHECK (eligibility_type IN ('students_only', 'college_students', 'open_to_all', 'beginners', 'other')),
  eligibility_details text,
  team_size_min integer,
  team_size_max integer,
  prize_pool_inr numeric(14,2),
  prize_description text,
  entry_fee_inr numeric(12,2),
  is_free_entry boolean,
  offers_certificates boolean,
  offers_internships boolean,
  rounds jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(rounds) = 'array'),
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(faqs) = 'array'),
  event_status text NOT NULL DEFAULT 'scheduled' CHECK (event_status IN ('scheduled', 'postponed', 'cancelled', 'moved_online')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  is_featured boolean NOT NULL DEFAULT false,
  seo_title text,
  seo_description text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.hackathons TO anon, authenticated;
GRANT ALL ON public.hackathons TO service_role;
ALTER TABLE public.hackathons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read verified published hackathons" ON public.hackathons FOR SELECT TO anon, authenticated USING (status = 'published' AND is_verified = true);

CREATE TABLE public.hackathon_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by_name text NOT NULL,
  submitted_by_email text NOT NULL,
  submitted_by_role text,
  organizer_name text NOT NULL,
  official_url text NOT NULL,
  source_url text,
  event_data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(event_data) = 'object'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT (submitted_by_name, submitted_by_email, submitted_by_role, organizer_name, official_url, source_url, event_data) ON public.hackathon_submissions TO anon, authenticated;
GRANT ALL ON public.hackathon_submissions TO service_role;
ALTER TABLE public.hackathon_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can submit hackathons for review" ON public.hackathon_submissions FOR INSERT TO anon, authenticated WITH CHECK (status = 'pending');

CREATE OR REPLACE FUNCTION public.validate_hackathon_listing()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.event_start_date IS NOT NULL AND NEW.event_end_date IS NOT NULL AND NEW.event_end_date < NEW.event_start_date THEN
    RAISE EXCEPTION 'event_end_date must be on or after event_start_date';
  END IF;
  IF NEW.registration_opens_at IS NOT NULL AND NEW.registration_deadline IS NOT NULL AND NEW.registration_deadline < NEW.registration_opens_at THEN
    RAISE EXCEPTION 'registration_deadline must be on or after registration_opens_at';
  END IF;
  IF NEW.team_size_min IS NOT NULL AND NEW.team_size_min < 1 THEN
    RAISE EXCEPTION 'team_size_min must be at least 1';
  END IF;
  IF NEW.team_size_max IS NOT NULL AND NEW.team_size_max < 1 THEN
    RAISE EXCEPTION 'team_size_max must be at least 1';
  END IF;
  IF NEW.team_size_min IS NOT NULL AND NEW.team_size_max IS NOT NULL AND NEW.team_size_max < NEW.team_size_min THEN
    RAISE EXCEPTION 'team_size_max must be greater than or equal to team_size_min';
  END IF;
  IF NEW.prize_pool_inr IS NOT NULL AND NEW.prize_pool_inr < 0 THEN
    RAISE EXCEPTION 'prize_pool_inr cannot be negative';
  END IF;
  IF NEW.entry_fee_inr IS NOT NULL AND NEW.entry_fee_inr < 0 THEN
    RAISE EXCEPTION 'entry_fee_inr cannot be negative';
  END IF;
  IF NEW.official_url !~* '^https?://' OR (NEW.source_url IS NOT NULL AND NEW.source_url !~* '^https?://') OR (NEW.organizer_url IS NOT NULL AND NEW.organizer_url !~* '^https?://') OR (NEW.online_url IS NOT NULL AND NEW.online_url !~* '^https?://') THEN
    RAISE EXCEPTION 'Hackathon links must use HTTP or HTTPS';
  END IF;
  IF NEW.status = 'published' THEN
    IF NOT NEW.is_verified THEN
      RAISE EXCEPTION 'A hackathon must be verified before publishing';
    END IF;
    IF NEW.event_start_date IS NULL OR NEW.event_end_date IS NULL OR btrim(NEW.organizer_name) = '' OR btrim(NEW.official_url) = '' THEN
      RAISE EXCEPTION 'Published hackathons require event dates, an organizer, and an official link';
    END IF;
    NEW.published_at := COALESCE(NEW.published_at, now());
    NEW.verified_at := COALESCE(NEW.verified_at, now());
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER validate_hackathon_listing_before_write BEFORE INSERT OR UPDATE ON public.hackathons FOR EACH ROW EXECUTE FUNCTION public.validate_hackathon_listing();
CREATE TRIGGER hackathons_updated_at BEFORE UPDATE ON public.hackathons FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER hackathon_submissions_updated_at BEFORE UPDATE ON public.hackathon_submissions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_hackathons_published_dates ON public.hackathons (event_start_date, registration_deadline) WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_hackathons_city_published ON public.hackathons (city_slug, event_start_date) WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_hackathons_state_published ON public.hackathons (state_slug, event_start_date) WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_hackathons_theme_tags ON public.hackathons USING gin (tech_themes);
CREATE INDEX idx_hackathons_stack_tags ON public.hackathons USING gin (tech_stack);
CREATE INDEX idx_hackathons_series_key ON public.hackathons (series_key) WHERE series_key IS NOT NULL;
CREATE INDEX idx_hackathon_submissions_review_queue ON public.hackathon_submissions (status, created_at DESC);