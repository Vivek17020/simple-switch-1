import { describe, expect, it } from "vitest";
import {
  filterGlobalEventsByTopic,
  getGlobalEventTopic,
  getIndexableGlobalEventTopics,
  matchesGlobalEventTopic,
} from "@/lib/global-event-topics.js";

const now = Date.parse("2026-12-01T00:00:00.000Z");
const event = (overrides: Record<string, unknown> = {}) => ({
  status: "published",
  is_verified: true,
  lifecycle_status: "scheduled",
  starts_at: "2027-01-10T10:00:00.000Z",
  ends_at: "2027-01-10T12:00:00.000Z",
  title: "AI and Machine Learning Summit",
  summary: "A verified technology event.",
  full_description: null,
  ...overrides,
});

describe("global event topics", () => {
  it("resolves known slugs and rejects unknown slugs", () => {
    expect(getGlobalEventTopic("ai-ml")?.label).toBe("AI & Machine Learning");
    expect(getGlobalEventTopic("not-a-topic")).toBeUndefined();
  });

  it("matches topic phrases without substring false positives", () => {
    expect(matchesGlobalEventTopic(event({ title: "AI for everyone" }), "ai-ml")).toBe(true);
    expect(matchesGlobalEventTopic(event({ title: "Chairperson leadership forum", summary: null }), "ai-ml")).toBe(false);
    expect(matchesGlobalEventTopic(event({ title: "Cloud Native DevOps Conference" }), "cloud-devops")).toBe(true);
  });

  it("filters out non-public, cancelled, and ended events", () => {
    const visible = filterGlobalEventsByTopic([
      event({ title: "Artificial Intelligence Expo" }),
      event({ title: "Cybersecurity Expo" }),
      event({ title: "AI past event", ends_at: "2026-11-30T00:00:00.000Z" }),
      event({ title: "AI cancelled event", lifecycle_status: "cancelled" }),
      event({ title: "AI unverified event", is_verified: false }),
    ], "ai-ml", now);
    expect(visible).toHaveLength(1);
    expect(visible[0].title).toBe("Artificial Intelligence Expo");
  });

  it("only marks topic hubs indexable when at least two active events match", () => {
    const topics = getIndexableGlobalEventTopics([
      event({ title: "AI Summit One" }),
      event({ title: "Artificial Intelligence Expo Two" }),
      event({ title: "Cybersecurity Meeting" }),
    ], now).map((topic) => topic.slug);
    expect(topics).toContain("ai-ml");
    expect(topics).not.toContain("cybersecurity");
  });
});