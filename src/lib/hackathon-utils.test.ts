import { describe, expect, it } from "vitest";
import { isClosingSoon } from "@/lib/hackathon-utils";
import { isIndexableHackathonFacet, slugifyHackathonFacet } from "@/lib/hackathon-taxonomy";
import { buildHackathonSitemapEntries } from "../../api/_sitemaps/hackathons.js";

describe("isClosingSoon", () => {
  const now = new Date("2026-11-27T00:00:00.000Z");

  it("includes a deadline exactly seven days away", () => {
    expect(isClosingSoon("2026-12-04T00:00:00.000Z", now)).toBe(true);
  });

  it("excludes deadlines more than seven days away and deadlines that passed", () => {
    expect(isClosingSoon("2026-12-05T00:00:00.000Z", now)).toBe(false);
    expect(isClosingSoon("2026-11-26T23:59:59.000Z", now)).toBe(false);
  });
});

describe("hackathon landing page facets", () => {
  it("only indexes a facet after it has at least two current listings", () => {
    expect(isIndexableHackathonFacet(1)).toBe(false);
    expect(isIndexableHackathonFacet(2)).toBe(true);
  });

  it("creates stable slugs for technology themes", () => {
    expect(slugifyHackathonFacet("AI & Machine Learning")).toBe("ai-and-machine-learning");
  });
});

describe("buildHackathonSitemapEntries", () => {
  const now = new Date("2026-11-29T00:00:00.000Z");

  it("includes the hub, published events with page-specific lastmod, and only indexable city/theme facets", () => {
    const entries = buildHackathonSitemapEntries(
      [
        {
          slug: "bengaluru-ai-sprint",
          city_slug: "bengaluru",
          tech_themes: ["AI & Machine Learning", "Web3"],
          event_status: "upcoming",
          registration_deadline: "2026-12-15T00:00:00.000Z",
          event_end_date: "2026-12-20T00:00:00.000Z",
          updated_at: "2026-11-28T10:00:00.000Z",
        },
        {
          slug: "bengaluru-agents-hack",
          city_slug: "bengaluru",
          tech_themes: ["AI & Machine Learning"],
          event_status: "upcoming",
          registration_deadline: "2026-12-22T00:00:00.000Z",
          event_end_date: "2026-12-25T00:00:00.000Z",
          updated_at: "2026-11-27T08:00:00.000Z",
        },
        {
          slug: "mumbai-concluded-hack",
          city_slug: "mumbai",
          tech_themes: ["Web3"],
          event_status: "upcoming",
          registration_deadline: "2026-11-01T00:00:00.000Z",
          event_end_date: "2026-11-05T00:00:00.000Z",
          updated_at: "2026-11-01T00:00:00.000Z",
        },
      ],
      "https://www.thebulletinbriefs.in",
      now,
    );

    const locs = entries.map((e) => e.loc);
    expect(locs).toContain("https://www.thebulletinbriefs.in/hackathons");
    expect(locs).toContain("https://www.thebulletinbriefs.in/hackathons/bengaluru-ai-sprint");
    expect(locs).toContain("https://www.thebulletinbriefs.in/hackathons/mumbai-concluded-hack");
    expect(locs).toContain("https://www.thebulletinbriefs.in/hackathons/in/bengaluru");
    expect(locs).toContain("https://www.thebulletinbriefs.in/hackathons/theme/ai-and-machine-learning");
    expect(locs).not.toContain("https://www.thebulletinbriefs.in/hackathons/in/mumbai");
    expect(locs).not.toContain("https://www.thebulletinbriefs.in/hackathons/theme/web3");

    const hub = entries.find((e) => e.loc.endsWith("/hackathons"));
    expect(hub?.lastmod).toBeUndefined();
    const detail = entries.find((e) => e.loc.endsWith("/bengaluru-ai-sprint"));
    expect(detail?.lastmod).toBe("2026-11-28");
  });
});