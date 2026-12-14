import { describe, expect, it } from "vitest";
import { buildHackathonEventJsonLd, type HackathonSchemaEvent } from "./hackathon-schema";
import { eventSchemaDate } from "./event-schema-values";

const event: HackathonSchemaEvent = {
  title: "Verified Tech Hackathon",
  short_description: "A reviewed hackathon.",
  tagline: null,
  mode: "online",
  event_start_date: "2026-12-20T09:00:00+05:30",
  event_end_date: "2026-12-21T18:00:00+05:30",
  event_status: "upcoming",
  organizer_name: "Tech Club",
  organizer_url: null,
  official_url: "https://example.org/hackathon",
  online_url: null,
  venue_name: null,
  city: null,
  state: null,
  entry_fee_inr: null,
  is_free_entry: true,
  registration_open: true,
  registration_deadline: "2026-12-15T00:00:00Z",
};
const canonical = "https://www.thebulletinbriefs.in/hackathons/tech-hackathon";

describe("hackathon Event structured data", () => {
  it("suppresses Event schema without an actual event start, even when registration has a date", () => {
    expect(buildHackathonEventJsonLd({ ...event, event_start_date: null }, null, canonical)).toBeNull();
    expect(buildHackathonEventJsonLd({ ...event, event_start_date: "not-a-date" }, null, canonical)).toBeNull();
  });

  it("preserves verified event date and timezone rather than substituting the registration deadline", () => {
    expect(buildHackathonEventJsonLd(event, null, canonical)?.startDate).toBe("2026-12-20T09:00:00+05:30");
  });

  it("uses the organizer website first and otherwise the official event website", () => {
    expect(buildHackathonEventJsonLd(event, null, canonical)?.organizer.url).toBe("https://example.org/hackathon");
    expect(buildHackathonEventJsonLd({ ...event, organizer_url: "https://example.org/club" }, null, canonical)?.organizer.url).toBe("https://example.org/club");
  });

  it("includes zero-price offers only for confirmed free entry", () => {
    expect(buildHackathonEventJsonLd(event, null, canonical)).toMatchObject({
      isAccessibleForFree: true,
      offers: { price: 0, priceCurrency: "INR" },
    });
  });

  it("preserves paid prices", () => {
    expect(buildHackathonEventJsonLd({ ...event, is_free_entry: false, entry_fee_inr: 499 }, null, canonical)).toMatchObject({
      isAccessibleForFree: false,
      offers: { price: 499 },
    });
  });

  it("never labels unknown admission as free", () => {
    const schema = buildHackathonEventJsonLd({ ...event, is_free_entry: null }, null, canonical);
    expect(schema).not.toHaveProperty("offers");
    expect(schema).not.toHaveProperty("isAccessibleForFree");
  });

  it("does not misrepresent an organizer as a performer", () => {
    expect(buildHackathonEventJsonLd(event, null, canonical)).not.toHaveProperty("performer");
  });
});

describe("verified ISO event dates", () => {
  it("rejects impossible dates while accepting a real date without inventing a time", () => {
    expect(eventSchemaDate("2026-02-30")).toBeUndefined();
    expect(eventSchemaDate("2026-12-20")).toBe("2026-12-20");
  });
});