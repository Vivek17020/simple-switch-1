import type { GlobalEvent } from "@/types/global-events";

export type CalendarEvent = Pick<
  GlobalEvent,
  "id" | "title" | "summary" | "full_description" | "organizer_name" | "official_url" | "starts_at" | "ends_at" | "venue_name" | "format"
> & { cityName?: string; countryName?: string };

export function toCalendarUtc(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function eventLocation(event: CalendarEvent): string {
  if (event.format === "online") return "Online";
  return [event.venue_name, event.cityName, event.countryName].filter(Boolean).join(", ");
}

export function buildGoogleCalendarUrl(event: CalendarEvent, canonicalUrl: string): string | null {
  const startsAt = toCalendarUtc(event.starts_at);
  if (!startsAt) return null;
  const endsAt = toCalendarUtc(event.ends_at);
  const details = [
    event.summary || event.full_description || "",
    event.organizer_name ? `Organizer: ${event.organizer_name}` : "",
    event.official_url ? `Official event page: ${event.official_url}` : "",
    `Directory details: ${canonicalUrl}`,
  ].filter(Boolean).join("\n\n");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${startsAt}/${endsAt ?? ""}`,
    details,
    location: eventLocation(event),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = "";
  let currentBytes = 0;
  for (const character of line) {
    const characterBytes = encoder.encode(character).length;
    if (currentBytes + characterBytes > 75) {
      folded += "\r\n ";
      currentBytes = 1;
    }
    folded += character;
    currentBytes += characterBytes;
  }
  return folded;
}

export function buildIcsCalendarContent(
  event: CalendarEvent,
  canonicalUrl: string,
  generatedAt = new Date(),
): string | null {
  const startsAt = toCalendarUtc(event.starts_at);
  if (!startsAt) return null;
  const endsAt = toCalendarUtc(event.ends_at);
  const description = [
    event.summary || event.full_description || "",
    event.organizer_name ? `Organizer: ${event.organizer_name}` : "",
    event.official_url ? `Official event page: ${event.official_url}` : "",
  ].filter(Boolean).join("\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TheBulletinBriefs//Global Events//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(event.id)}@thebulletinbriefs.in`,
    `DTSTAMP:${toCalendarUtc(generatedAt.toISOString())}`,
    `DTSTART:${startsAt}`,
    ...(endsAt ? [`DTEND:${endsAt}`] : []),
    `SUMMARY:${escapeIcsText(event.title)}`,
    ...(description ? [`DESCRIPTION:${escapeIcsText(description)}`] : []),
    ...(eventLocation(event) ? [`LOCATION:${escapeIcsText(eventLocation(event))}`] : []),
    `URL:${escapeIcsText(canonicalUrl)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  return lines.map(foldIcsLine).join("\r\n");
}