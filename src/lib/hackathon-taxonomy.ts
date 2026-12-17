import type { Hackathon } from "@/types/hackathons";
import { isHackathonConcluded } from "@/lib/hackathon-utils";

export const MIN_INDEXABLE_HACKATHON_FACET_EVENTS = 2;

export type HackathonFacetLink = {
  slug: string;
  label: string;
  count: number;
};

export function slugifyHackathonFacet(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isIndexableHackathonFacet(eventCount: number): boolean {
  return eventCount >= MIN_INDEXABLE_HACKATHON_FACET_EVENTS;
}

function currentEvents(events: Hackathon[]): Hackathon[] {
  return events.filter((event) => !isHackathonConcluded(event));
}

export function getHackathonCityFacets(events: Hackathon[]): HackathonFacetLink[] {
  const facets = new Map<string, HackathonFacetLink>();
  currentEvents(events).forEach((event) => {
    if (!event.city || !event.city_slug) return;
    const existing = facets.get(event.city_slug);
    facets.set(event.city_slug, {
      slug: event.city_slug,
      label: event.city,
      count: (existing?.count ?? 0) + 1,
    });
  });

  return [...facets.values()]
    .filter((facet) => isIndexableHackathonFacet(facet.count))
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function getHackathonThemeFacets(events: Hackathon[]): HackathonFacetLink[] {
  const facets = new Map<string, HackathonFacetLink>();
  currentEvents(events).forEach((event) => {
    event.tech_themes.forEach((theme) => {
      const slug = slugifyHackathonFacet(theme);
      if (!slug) return;
      const existing = facets.get(slug);
      facets.set(slug, {
        slug,
        label: existing?.label ?? theme,
        count: (existing?.count ?? 0) + 1,
      });
    });
  });

  return [...facets.values()]
    .filter((facet) => isIndexableHackathonFacet(facet.count))
    .sort((left, right) => left.label.localeCompare(right.label));
}