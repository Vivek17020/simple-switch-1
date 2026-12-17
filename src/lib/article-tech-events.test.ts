import { describe, expect, it } from "vitest";
import { selectArticleTechEvents } from "@/lib/article-tech-events";
import type { GlobalEvent } from "@/types/global-events";

const now = Date.parse("2026-12-03T00:00:00.000Z");

function makeEvent(overrides: Partial<GlobalEvent> = {}): GlobalEvent {
  return {
    id: "event-1",
    slug: "ai-summit",
    title: "AI Summit",
    event_type: "conference",
    summary: "A global AI conference.",
    full_description: null,
    organizer_name: "Technology Group",
    official_url: "https://example.org/event",
    source_url: null,
    country_code: "US",
    city_id: null,
    venue_name: null,
    format: "hybrid",
    eligibility: null,
    is_international: true,
    eligible_country_codes: [],
    timezone: "America/New_York",
    currency_code: "USD",
    price_amount: null,
    registration_deadline: null,
    starts_at: "2027-01-15T12:00:00.000Z",
    ends_at: "2027-01-15T16:00:00.000Z",
    source_identity: null,
    source_event_id: null,
    lifecycle_status: "scheduled",
    status: "published",
    is_verified: true,
    verified_at: "2026-11-01T00:00:00.000Z",
    last_verified_at: "2026-11-01T00:00:00.000Z",
    published_at: "2026-11-01T00:00:00.000Z",
    created_at: "2026-11-01T00:00:00.000Z",
    updated_at: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("article technology event selection", () => {
  it("keeps only verified, published upcoming tech events in the US or Europe", () => {
    const selected = selectArticleTechEvents([
      makeEvent({ id: "us-ai", country_code: "US" }),
      makeEvent({ id: "uk-software", country_code: "GB", title: "Software Developer Conference" }),
      makeEvent({ id: "australia-ai", country_code: "AU" }),
      makeEvent({ id: "us-past", starts_at: "2026-12-02T12:00:00.000Z", ends_at: "2026-12-02T16:00:00.000Z" }),
      makeEvent({ id: "unverified", is_verified: false }),
      makeEvent({ id: "pending", status: "pending" }),
      makeEvent({ id: "cancelled", lifecycle_status: "cancelled" }),
      makeEvent({ id: "not-tech", title: "Student Leadership Forum", summary: "A campus leadership event." }),
    ], now);

    expect(selected.map((event) => event.id)).toEqual(["us-ai", "uk-software"]);
  });

  it("returns at most three matching events in date order", () => {
    const selected = selectArticleTechEvents([
      makeEvent({ id: "third", starts_at: "2027-03-15T12:00:00.000Z", ends_at: "2027-03-15T16:00:00.000Z" }),
      makeEvent({ id: "first", starts_at: "2027-01-15T12:00:00.000Z" }),
      makeEvent({ id: "fourth", starts_at: "2027-04-15T12:00:00.000Z", ends_at: "2027-04-15T16:00:00.000Z" }),
      makeEvent({ id: "second", starts_at: "2027-02-15T12:00:00.000Z", ends_at: "2027-02-15T16:00:00.000Z" }),
    ], now);

    expect(selected.map((event) => event.id)).toEqual(["first", "second", "third"]);
  });

  it("keeps the showcase within upcoming 2026–2027 start dates", () => {
    const selected = selectArticleTechEvents([
      makeEvent({ id: "starts-now", starts_at: "2026-12-03T00:00:00.000Z", ends_at: null }),
      makeEvent({ id: "in-2027", starts_at: "2027-06-15T12:00:00.000Z", ends_at: "2027-06-15T16:00:00.000Z" }),
      makeEvent({ id: "already-started", starts_at: "2026-12-02T12:00:00.000Z", ends_at: "2026-12-05T12:00:00.000Z" }),
      makeEvent({ id: "outside-window", starts_at: "2028-01-01T00:00:00.000Z" }),
    ], now);

    expect(selected.map((event) => event.id)).toEqual(["starts-now", "in-2027"]);
  });
});