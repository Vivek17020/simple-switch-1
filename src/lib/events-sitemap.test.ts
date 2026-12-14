import { describe, it, expect } from "vitest";
import { buildEventSitemapEntries } from "../../api/_sitemaps/events.js";

const now = new Date("2026-12-01T00:00:00Z");
const base = "https://x.test";
const ev = (o: Record<string, unknown>) => ({ status: "published", is_verified: true, starts_at: "2026-12-10T10:00:00Z", ends_at: "2026-12-10T12:00:00Z", updated_at: "2026-11-30T10:00:00Z", ...o });

describe("events sitemap", () => {
  it("lists only published, verified, upcoming events", () => {
    const locs = buildEventSitemapEntries([
      ev({ slug: "ok" }),
      ev({ slug: "pending", status: "pending" }),
      ev({ slug: "unverified", is_verified: false }),
      ev({ slug: "past", starts_at: "2026-11-01T10:00:00Z", ends_at: "2026-11-01T12:00:00Z" }),
    ], base, now).map((e: { loc: string }) => e.loc);
    expect(locs).toEqual([`${base}/events`, `${base}/events/ok`]);
  });

  it("omits the hub when no event qualifies", () => {
    expect(buildEventSitemapEntries([ev({ slug: "p", status: "pending" })], base, now)).toEqual([]);
  });

  it("includes only countries and cities with upcoming published verified events", () => {
    const entries = buildEventSitemapEntries([
      ev({ slug: "paris-tech", country_code: "FR", city_id: "paris" }),
      ev({ slug: "past-london", country_code: "GB", city_id: "london", ends_at: "2026-11-30T12:00:00Z" }),
      ev({ slug: "pending-sydney", country_code: "AU", city_id: "sydney", status: "pending" }),
      ev({ slug: "unverified-melbourne", country_code: "AU", city_id: "melbourne", is_verified: false }),
    ], base, now, [
      { iso_code: "FR", slug: "france" },
      { iso_code: "GB", slug: "united-kingdom" },
      { iso_code: "AU", slug: "australia" },
    ], [
      { id: "paris", country_code: "FR", city_slug: "paris" },
      { id: "london", country_code: "GB", city_slug: "london" },
      { id: "sydney", country_code: "AU", city_slug: "sydney" },
      { id: "melbourne", country_code: "AU", city_slug: "melbourne" },
    ]).map((entry: { loc: string }) => entry.loc);

    expect(entries).toEqual([
      `${base}/events`,
      `${base}/events/france`,
      `${base}/events/france/paris`,
      `${base}/events/paris-tech`,
    ]);
  });
});

describe("events sitemap topic hubs", () => {
  it("adds a topic hub only when it has at least two upcoming events", () => {
    const locs = buildEventSitemapEntries([
      ev({ slug: "a", title: "Machine learning summit" }),
      ev({ slug: "b", title: "Generative AI workshop" }),
      ev({ slug: "c", title: "Blockchain meetup" }),
    ], base, now).map((e: { loc: string }) => e.loc);
    expect(locs).toContain(`${base}/events/topic/ai-ml`);
    expect(locs).not.toContain(`${base}/events/topic/web3`);
  });
});
