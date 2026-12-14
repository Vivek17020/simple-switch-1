import { supabase } from "@/integrations/supabase/client";
import { filterHackathons } from "@/lib/hackathon-utils";
import { slugifyHackathonFacet } from "@/lib/hackathon-taxonomy";
import type { Hackathon, HackathonFilters } from "@/types/hackathons";

export async function fetchPublishedHackathons(filters: HackathonFilters = {}): Promise<Hackathon[]> {
  const { data, error } = await supabase
    .from("hackathons")
    .select("*")
    .eq("status", "published")
    .eq("is_verified", true)
    .limit(500);

  if (error) throw new Error(`Could not load hackathons: ${error.message}`);
  return filterHackathons(data ?? [], filters);
}

export async function fetchHackathonBySlug(slug: string): Promise<Hackathon | null> {
  const { data, error } = await supabase
    .from("hackathons")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .eq("is_verified", true)
    .maybeSingle();

  if (error) throw new Error(`Could not load this hackathon: ${error.message}`);
  return data;
}

export async function fetchHackathonsByCity(citySlug: string): Promise<Hackathon[]> {
  return fetchPublishedHackathons({ citySlug });
}

export async function fetchHackathonsByThemeSlug(themeSlug: string): Promise<Hackathon[]> {
  const events = await fetchPublishedHackathons();
  return events.filter((event) => event.tech_themes.some((theme) => slugifyHackathonFacet(theme) === themeSlug));
}

export async function fetchRelatedHackathons(
  currentId: string,
  citySlug: string | null,
  techThemes: string[],
  limit = 3,
): Promise<Hackathon[]> {
  const events = await fetchPublishedHackathons({ status: "open" });
  const themes = new Set(techThemes.map((theme) => theme.toLocaleLowerCase()));

  return events
    .filter((event) => event.id !== currentId)
    .map((event) => ({
      event,
      score: Number(Boolean(citySlug && event.city_slug === citySlug))
        + event.tech_themes.filter((theme) => themes.has(theme.toLocaleLowerCase())).length,
    }))
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map(({ event }) => event);
}