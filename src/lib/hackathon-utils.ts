import type { Hackathon, HackathonFilters } from "@/types/hackathons";

const DAY_MS = 24 * 60 * 60 * 1000;

export function isClosingSoon(
  deadline: string | null,
  now: Date = new Date(),
): boolean {
  if (!deadline) return false;
  const deadlineTime = Date.parse(deadline);
  if (Number.isNaN(deadlineTime)) return false;
  const remaining = deadlineTime - now.getTime();
  return remaining >= 0 && remaining <= 7 * DAY_MS;
}

export function isHackathonConcluded(
  event: Pick<Hackathon, "event_status" | "registration_deadline" | "event_end_date">,
  now: Date = new Date(),
): boolean {
  if (event.event_status === "cancelled") return true;
  const nowTime = now.getTime();
  const deadline = event.registration_deadline ? Date.parse(event.registration_deadline) : null;
  const eventEnd = event.event_end_date ? Date.parse(event.event_end_date) : null;
  return (deadline !== null && !Number.isNaN(deadline) && deadline < nowTime)
    || (eventEnd !== null && !Number.isNaN(eventEnd) && eventEnd < nowTime);
}

export function isRegistrationOpen(
  event: Pick<Hackathon, "registration_open" | "registration_deadline" | "event_status" | "event_end_date">,
  now: Date = new Date(),
): boolean {
  if (isHackathonConcluded(event, now) || event.registration_open === false) return false;
  if (event.registration_open === true) return true;
  return Boolean(event.registration_deadline && Date.parse(event.registration_deadline) >= now.getTime());
}

export function isHackathonFree(event: Pick<Hackathon, "is_free_entry" | "entry_fee_inr">): boolean {
  return event.is_free_entry === true || event.entry_fee_inr === 0;
}

export function filterHackathons(
  events: Hackathon[],
  filters: HackathonFilters,
  now: Date = new Date(),
): Hackathon[] {
  const query = filters.q?.trim().toLocaleLowerCase() ?? "";
  const matches = events.filter((event) => {
    if (filters.mode && filters.mode !== "all" && event.mode !== filters.mode) return false;
    if (filters.citySlug && event.city_slug !== filters.citySlug) return false;
    if (filters.theme && !event.tech_themes.some((theme) => theme.toLocaleLowerCase() === filters.theme?.toLocaleLowerCase())) return false;
    if (query) {
      const searchable = [
        event.title,
        event.organizer_name,
        event.city,
        event.state,
        event.short_description,
        ...event.tech_themes,
        ...event.tech_stack,
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      if (!searchable.includes(query)) return false;
    }

    switch (filters.status) {
      case "open":
        return isRegistrationOpen(event, now);
      case "closing":
        return isRegistrationOpen(event, now) && isClosingSoon(event.registration_deadline, now);
      case "free":
        return isHackathonFree(event);
      default:
        return true;
    }
  });

  return matches.sort((left, right) => {
    const leftClosed = isHackathonConcluded(left, now);
    const rightClosed = isHackathonConcluded(right, now);
    if (leftClosed !== rightClosed) return leftClosed ? 1 : -1;
    const leftDeadline = left.registration_deadline ? Date.parse(left.registration_deadline) : Number.POSITIVE_INFINITY;
    const rightDeadline = right.registration_deadline ? Date.parse(right.registration_deadline) : Number.POSITIVE_INFINITY;
    return leftDeadline - rightDeadline;
  });
}