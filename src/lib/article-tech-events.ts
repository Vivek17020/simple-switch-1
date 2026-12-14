import type { GlobalEvent } from "@/types/global-events";

const EVENT_COUNTRY_CODES = new Set([
  "US",
  "AD", "AL", "AT", "BA", "BE", "BG", "BY", "CH", "CY", "CZ", "DE", "DK", "EE",
  "ES", "FI", "FR", "GB", "GR", "HR", "HU", "IE", "IS", "IT", "LI", "LT", "LU",
  "LV", "MC", "MD", "ME", "MK", "MT", "NL", "NO", "PL", "PT", "RO", "RS", "RU",
  "SE", "SI", "SK", "SM", "TR", "UA", "VA", "XK",
]);

const TECH_EVENT_TERMS = /\b(?:ai|artificial intelligence|machine learning|deep learning|generative ai|agentic ai|technology|tech|software|developer|programming|data science|cloud|cybersecurity|cyber security|robotics|blockchain|web3|open source|computer science|computing|system design|quantum computing|semiconductor|digital transformation)\b/i;
const EVENT_WINDOW_START = Date.parse("2026-01-01T00:00:00.000Z");
const EVENT_WINDOW_END = Date.parse("2028-01-01T00:00:00.000Z");

export function selectArticleTechEvents(events: GlobalEvent[], now = Date.now()): GlobalEvent[] {
  return events
    .filter((event) => {
      if (event.status !== "published" || !event.is_verified || event.lifecycle_status === "cancelled") return false;
      if (!event.country_code || !EVENT_COUNTRY_CODES.has(event.country_code.toUpperCase())) return false;

      const start = Date.parse(event.starts_at || "");
      const end = Date.parse(event.ends_at || event.starts_at || "");
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < now ||
        start < EVENT_WINDOW_START ||
        start >= EVENT_WINDOW_END ||
        end < start
      ) return false;

      const searchableText = [event.title, event.summary, event.full_description, event.event_type]
        .filter(Boolean)
        .join(" ");
      return TECH_EVENT_TERMS.test(searchableText);
    })
    .sort((a, b) => Date.parse(a.starts_at || "") - Date.parse(b.starts_at || ""))
    .slice(0, 3);
}