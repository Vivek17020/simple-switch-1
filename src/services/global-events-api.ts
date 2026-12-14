import { supabase } from "@/integrations/supabase/client";
import type { EventCity, EventCountry, GlobalEvent, GlobalEventFilters } from "@/types/global-events";

type QueryResult<T> = {
  data: T | null;
  error: { message: string } | null;
};

type ReadQuery<T> = PromiseLike<QueryResult<T>> & {
  select(columns: string): ReadQuery<T>;
  eq(column: string, value: string | boolean): ReadQuery<T>;
  ilike(column: string, pattern: string): ReadQuery<T>;
  order(column: string, options: { ascending: boolean; nullsFirst?: boolean }): ReadQuery<T>;
  limit(count: number): ReadQuery<T>;
};

type GlobalEventsClient = {
  from<T>(table: string): ReadQuery<T>;
};

// Keep this module locally typed until the external database schema is available for type generation.
const eventsClient = supabase as unknown as GlobalEventsClient;

function safeLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return 100;
  return Math.min(Math.max(Math.trunc(limit), 1), 200);
}

export async function fetchPublishedGlobalEvents(
  filters: GlobalEventFilters = {},
): Promise<GlobalEvent[]> {
  let query = eventsClient
    .from<GlobalEvent[]>("global_events")
    .select("*")
    .eq("status", "published")
    .eq("is_verified", true);

  if (filters.eventType) query = query.eq("event_type", filters.eventType);
  if (filters.format) query = query.eq("format", filters.format);
  if (filters.countryCode) query = query.eq("country_code", filters.countryCode);
  if (filters.cityId) query = query.eq("city_id", filters.cityId);

  const search = filters.search?.trim().slice(0, 120);
  if (search) query = query.ilike("title", `%${search}%`);

  const { data, error } = await query
    .order("starts_at", { ascending: true, nullsFirst: false })
    .limit(safeLimit(filters.limit));

  if (error) throw new Error(`Could not load global events: ${error.message}`);
  return data ?? [];
}

export async function fetchPublishedGlobalEventBySlug(slug: string): Promise<GlobalEvent | null> {
  const { data, error } = await eventsClient
    .from<GlobalEvent[]>("global_events")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .eq("is_verified", true)
    .limit(1);

  if (error) throw new Error(`Could not load this global event: ${error.message}`);
  return data?.[0] ?? null;
}

export async function fetchActiveEventCountries(): Promise<EventCountry[]> {
  const { data, error } = await eventsClient
    .from<EventCountry[]>("event_countries")
    .select("*")
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (error) throw new Error(`Could not load event countries: ${error.message}`);
  return data ?? [];
}

export async function fetchActiveEventCountryBySlug(slug: string): Promise<EventCountry | null> {
  const { data, error } = await eventsClient
    .from<EventCountry[]>("event_countries")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .limit(1);

  if (error) throw new Error(`Could not load this event country: ${error.message}`);
  return data?.[0] ?? null;
}

export async function fetchActiveEventCities(countryCode?: string): Promise<EventCity[]> {
  let query = eventsClient
    .from<EventCity[]>("event_cities")
    .select("*")
    .eq("is_active", true)
  if (countryCode) query = query.eq("country_code", countryCode);

  const { data, error } = await query.order("city_name", { ascending: true });

  if (error) throw new Error(`Could not load event cities: ${error.message}`);
  return data ?? [];
}