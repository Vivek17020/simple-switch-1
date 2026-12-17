ALTER TABLE public.hackathons ADD COLUMN IF NOT EXISTS registration_open boolean, ADD COLUMN IF NOT EXISTS participants_count integer;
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
    IF (NEW.event_start_date IS NULL AND NEW.event_end_date IS NULL) OR btrim(NEW.organizer_name) = '' OR btrim(NEW.official_url) = '' THEN
      RAISE EXCEPTION 'Published hackathons require at least one event date, an organizer, and an official link';
    END IF;
    NEW.published_at := COALESCE(NEW.published_at, now());
    NEW.verified_at := COALESCE(NEW.verified_at, now());
  END IF;
  RETURN NEW;
END;
$$;