CREATE TABLE public.event_countries (
  iso_code text PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  default_currency text,
  default_timezone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.event_countries TO anon, authenticated;
GRANT ALL ON public.event_countries TO service_role;
ALTER TABLE public.event_countries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active event countries are public" ON public.event_countries FOR SELECT TO anon, authenticated USING (is_active = true);

CREATE TABLE public.event_cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code text NOT NULL REFERENCES public.event_countries(iso_code) ON UPDATE CASCADE ON DELETE RESTRICT,
  city_name text NOT NULL,
  city_slug text NOT NULL,
  region_name text NOT NULL DEFAULT '',
  region_slug text NOT NULL DEFAULT '',
  timezone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country_code, region_slug, city_slug)
);
GRANT SELECT ON public.event_cities TO anon, authenticated;
GRANT ALL ON public.event_cities TO service_role;
ALTER TABLE public.event_cities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active event cities are public" ON public.event_cities FOR SELECT TO anon, authenticated USING (is_active = true);

CREATE TABLE public.global_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  event_type text NOT NULL,
  summary text,
  full_description text,
  organizer_name text NOT NULL,
  official_url text NOT NULL,
  source_url text,
  country_code text REFERENCES public.event_countries(iso_code) ON UPDATE CASCADE ON DELETE RESTRICT,
  city_id uuid REFERENCES public.event_cities(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  venue_name text,
  format text NOT NULL DEFAULT 'online',
  eligibility text,
  is_international boolean NOT NULL DEFAULT false,
  eligible_country_codes text[] NOT NULL DEFAULT '{}',
  timezone text NOT NULL DEFAULT 'UTC',
  currency_code text,
  price_amount numeric(14,2),
  registration_deadline timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  source_identity text,
  source_event_id text,
  lifecycle_status text NOT NULL DEFAULT 'scheduled',
  status text NOT NULL DEFAULT 'pending',
  is_verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  last_verified_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.global_events TO anon, authenticated;
GRANT ALL ON public.global_events TO service_role;
ALTER TABLE public.global_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read verified published global events" ON public.global_events FOR SELECT TO anon, authenticated USING (status = 'published' AND is_verified = true);

CREATE OR REPLACE FUNCTION public.validate_event_country()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.iso_code := upper(btrim(NEW.iso_code));
  NEW.name := btrim(NEW.name);
  NEW.slug := lower(btrim(NEW.slug));
  NEW.default_currency := nullif(upper(btrim(NEW.default_currency)), '');
  NEW.default_timezone := nullif(btrim(NEW.default_timezone), '');

  IF NEW.iso_code !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'Country code must be a two-letter ISO-style code';
  END IF;
  IF NEW.name = '' OR NEW.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Country name and URL slug are required and must be valid';
  END IF;
  IF NEW.default_currency IS NOT NULL AND NEW.default_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Default currency must be a three-letter code';
  END IF;
  IF NEW.default_timezone IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_timezone_names WHERE name = NEW.default_timezone
  ) THEN
    RAISE EXCEPTION 'Default timezone must be a valid IANA timezone';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_event_city()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.country_code := upper(btrim(NEW.country_code));
  NEW.city_name := btrim(NEW.city_name);
  NEW.city_slug := lower(btrim(NEW.city_slug));
  NEW.region_name := btrim(NEW.region_name);
  NEW.region_slug := lower(btrim(NEW.region_slug));
  NEW.timezone := nullif(btrim(NEW.timezone), '');

  IF NEW.city_name = '' OR NEW.city_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'City name and URL slug are required and must be valid';
  END IF;
  IF NEW.region_slug <> '' AND NEW.region_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Region URL slug must be valid';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.event_countries WHERE iso_code = NEW.country_code
  ) THEN
    RAISE EXCEPTION 'City country must exist in the event country list';
  END IF;
  IF NEW.timezone IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_timezone_names WHERE name = NEW.timezone
  ) THEN
    RAISE EXCEPTION 'City timezone must be a valid IANA timezone';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_global_event()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  city_country_code text;
  eligible_code text;
BEGIN
  NEW.slug := lower(btrim(NEW.slug));
  NEW.title := btrim(NEW.title);
  NEW.organizer_name := btrim(NEW.organizer_name);
  NEW.country_code := nullif(upper(btrim(NEW.country_code)), '');
  NEW.timezone := btrim(NEW.timezone);
  NEW.currency_code := nullif(upper(btrim(NEW.currency_code)), '');
  NEW.source_identity := nullif(lower(btrim(NEW.source_identity)), '');
  NEW.source_event_id := nullif(btrim(NEW.source_event_id), '');
  NEW.eligible_country_codes := COALESCE(NEW.eligible_country_codes, '{}');

  IF NEW.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR NEW.title = '' OR NEW.organizer_name = '' THEN
    RAISE EXCEPTION 'Event slug, title, and organizer are required and must be valid';
  END IF;
  IF NEW.event_type NOT IN ('hackathon', 'competition', 'workshop', 'conference', 'campus_festival', 'research_event', 'career_opportunity', 'other') THEN
    RAISE EXCEPTION 'Unsupported global event type';
  END IF;
  IF NEW.format NOT IN ('online', 'in_person', 'hybrid') THEN
    RAISE EXCEPTION 'Unsupported event format';
  END IF;
  IF NEW.lifecycle_status NOT IN ('scheduled', 'postponed', 'cancelled', 'moved_online') THEN
    RAISE EXCEPTION 'Unsupported event lifecycle status';
  END IF;
  IF NEW.status NOT IN ('pending', 'published', 'archived') THEN
    RAISE EXCEPTION 'Unsupported global event publication status';
  END IF;
  IF NEW.timezone = '' OR NOT EXISTS (
    SELECT 1 FROM pg_timezone_names WHERE name = NEW.timezone
  ) THEN
    RAISE EXCEPTION 'Event timezone must be a valid IANA timezone';
  END IF;
  IF NEW.currency_code IS NOT NULL AND NEW.currency_code !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Currency must be a three-letter code';
  END IF;
  IF NEW.price_amount IS NOT NULL AND NEW.price_amount < 0 THEN
    RAISE EXCEPTION 'Event price cannot be negative';
  END IF;
  IF NEW.price_amount IS NOT NULL AND NEW.currency_code IS NULL THEN
    RAISE EXCEPTION 'A currency is required when an event price is provided';
  END IF;
  IF NEW.official_url !~* '^https?://[^[:space:]]+$' OR
     (NEW.source_url IS NOT NULL AND NEW.source_url !~* '^https?://[^[:space:]]+$') THEN
    RAISE EXCEPTION 'Official and source links must use HTTP or HTTPS';
  END IF;
  IF NEW.starts_at IS NOT NULL AND NEW.ends_at IS NOT NULL AND NEW.ends_at < NEW.starts_at THEN
    RAISE EXCEPTION 'Event end must be on or after its start';
  END IF;
  IF (NEW.source_identity IS NULL) <> (NEW.source_event_id IS NULL) THEN
    RAISE EXCEPTION 'Source identity and source event ID must be provided together';
  END IF;

  IF NEW.country_code IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.event_countries
    WHERE iso_code = NEW.country_code AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Event country must be active in the event country list';
  END IF;
  IF NEW.city_id IS NOT NULL THEN
    SELECT country_code INTO city_country_code
    FROM public.event_cities
    WHERE id = NEW.city_id AND is_active = true;
    IF city_country_code IS NULL THEN
      RAISE EXCEPTION 'Event city must be active in the event city list';
    END IF;
    IF NEW.country_code IS DISTINCT FROM city_country_code THEN
      RAISE EXCEPTION 'Event country must match the selected city country';
    END IF;
  END IF;
  IF NEW.format IN ('in_person', 'hybrid') AND (NEW.country_code IS NULL OR NEW.city_id IS NULL) THEN
    RAISE EXCEPTION 'In-person and hybrid events require a country and city';
  END IF;

  FOREACH eligible_code IN ARRAY NEW.eligible_country_codes LOOP
    eligible_code := upper(btrim(eligible_code));
    IF eligible_code !~ '^[A-Z]{2}$' OR NOT EXISTS (
      SELECT 1 FROM public.event_countries
      WHERE iso_code = eligible_code AND is_active = true
    ) THEN
      RAISE EXCEPTION 'Eligible countries must be active two-letter country codes';
    END IF;
  END LOOP;
  SELECT COALESCE(array_agg(upper(btrim(code))), '{}')
  INTO NEW.eligible_country_codes
  FROM unnest(NEW.eligible_country_codes) AS code;

  IF NEW.is_verified THEN
    NEW.verified_at := COALESCE(NEW.verified_at, now());
  ELSE
    NEW.verified_at := NULL;
  END IF;
  IF NEW.status = 'published' THEN
    IF NOT NEW.is_verified THEN
      RAISE EXCEPTION 'A global event must be verified before publishing';
    END IF;
    IF NEW.starts_at IS NULL THEN
      RAISE EXCEPTION 'Published global events require a start date';
    END IF;
    NEW.published_at := COALESCE(NEW.published_at, now());
    NEW.last_verified_at := COALESCE(NEW.last_verified_at, NEW.verified_at, now());
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_event_country_before_write BEFORE INSERT OR UPDATE ON public.event_countries FOR EACH ROW EXECUTE FUNCTION public.validate_event_country();
CREATE TRIGGER validate_event_city_before_write BEFORE INSERT OR UPDATE ON public.event_cities FOR EACH ROW EXECUTE FUNCTION public.validate_event_city();
CREATE TRIGGER validate_global_event_before_write BEFORE INSERT OR UPDATE ON public.global_events FOR EACH ROW EXECUTE FUNCTION public.validate_global_event();
CREATE TRIGGER event_countries_updated_at BEFORE UPDATE ON public.event_countries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER event_cities_updated_at BEFORE UPDATE ON public.event_cities FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER global_events_updated_at BEFORE UPDATE ON public.global_events FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE UNIQUE INDEX idx_global_events_source_identity
  ON public.global_events (lower(source_identity), source_event_id)
  WHERE source_identity IS NOT NULL AND source_event_id IS NOT NULL;
CREATE INDEX idx_global_events_public_dates
  ON public.global_events (starts_at)
  WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_global_events_country_dates
  ON public.global_events (country_code, starts_at)
  WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_global_events_city_dates
  ON public.global_events (city_id, starts_at)
  WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_global_events_type_dates
  ON public.global_events (event_type, starts_at)
  WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_global_events_format_dates
  ON public.global_events (format, starts_at)
  WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_global_events_deadline
  ON public.global_events (registration_deadline)
  WHERE status = 'published' AND is_verified = true;
CREATE INDEX idx_event_cities_country_active
  ON public.event_cities (country_code, city_name)
  WHERE is_active = true;