export const GLOBAL_EVENT_TYPES = [
  "hackathon",
  "competition",
  "workshop",
  "conference",
  "campus_festival",
  "research_event",
  "career_opportunity",
  "other",
] as const;

export type GlobalEventType = (typeof GLOBAL_EVENT_TYPES)[number];
export type GlobalEventFormat = "online" | "in_person" | "hybrid";
export type GlobalEventStatus = "pending" | "published" | "archived";
export type GlobalEventLifecycle = "scheduled" | "postponed" | "cancelled" | "moved_online";

export interface GlobalEvent {
  id: string;
  slug: string;
  title: string;
  event_type: GlobalEventType;
  summary: string | null;
  full_description: string | null;
  organizer_name: string;
  official_url: string;
  source_url: string | null;
  country_code: string | null;
  city_id: string | null;
  venue_name: string | null;
  format: GlobalEventFormat;
  eligibility: string | null;
  is_international: boolean;
  eligible_country_codes: string[];
  timezone: string;
  currency_code: string | null;
  price_amount: number | null;
  registration_deadline: string | null;
  starts_at: string | null;
  ends_at: string | null;
  source_identity: string | null;
  source_event_id: string | null;
  lifecycle_status: GlobalEventLifecycle;
  status: GlobalEventStatus;
  is_verified: boolean;
  verified_at: string | null;
  last_verified_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventCountry {
  iso_code: string;
  name: string;
  slug: string;
  default_currency: string | null;
  default_timezone: string | null;
  is_active: boolean;
  created_at: string;
}

export interface EventCity {
  id: string;
  country_code: string;
  city_name: string;
  city_slug: string;
  region_name: string;
  region_slug: string;
  timezone: string | null;
  is_active: boolean;
  created_at: string;
}

export interface GlobalEventFilters {
  search?: string;
  eventType?: GlobalEventType;
  format?: GlobalEventFormat;
  countryCode?: string;
  cityId?: string;
  limit?: number;
}