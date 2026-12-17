import { describe, expect, it } from "vitest";
import { buildGoogleCalendarUrl, buildIcsCalendarContent, toCalendarUtc } from "@/lib/event-calendar";

const calendarEvent = {
  id: "event-123",
  title: "AI, Data & Security Summit",
  summary: "A global event; organizer details follow.",
  full_description: null,
  organizer_name: "Example Organizer",
  official_url: "https://example.org/event",
  starts_at: "2027-01-15T12:30:00.000Z",
  ends_at: "2027-01-15T16:00:00.000Z",
  venue_name: "Hall A",
  format: "in_person" as const,
  cityName: "Berlin",
  countryName: "Germany",
};

describe("event calendar exports", () => {
  it("formats event times in UTC for both calendar formats", () => {
    expect(toCalendarUtc(calendarEvent.starts_at)).toBe("20270115T123000Z");
    expect(buildGoogleCalendarUrl(calendarEvent, "https://www.thebulletinbriefs.in/events/ai-summit"))
      .toContain("dates=20270115T123000Z%2F20270115T160000Z");
    expect(buildIcsCalendarContent(calendarEvent, "https://www.thebulletinbriefs.in/events/ai-summit", new Date("2026-12-01T00:00:00.000Z")))
      .toContain("DTSTART:20270115T123000Z\r\nDTEND:20270115T160000Z");
  });

  it("escapes text fields and omits unavailable end dates instead of inventing a duration", () => {
    const ics = buildIcsCalendarContent({ ...calendarEvent, title: "A, B; C\\D", ends_at: null }, "https://example.org/event");
    expect(ics).toContain("SUMMARY:A\\, B\\; C\\\\D");
    expect(ics).not.toContain("DTEND:");
  });

  it("does not offer calendar data when the event start is missing or invalid", () => {
    expect(toCalendarUtc(null)).toBeNull();
    expect(buildGoogleCalendarUrl({ ...calendarEvent, starts_at: "invalid" }, "https://example.org/event")).toBeNull();
    expect(buildIcsCalendarContent({ ...calendarEvent, starts_at: null }, "https://example.org/event")).toBeNull();
  });
});