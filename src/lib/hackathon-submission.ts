export type HackathonSubmissionMode = "online" | "in_person" | "hybrid";

export type HackathonSubmissionSchedule = {
  mode: HackathonSubmissionMode;
  city: string;
  state: string;
  registrationDeadline: string;
  eventStartDate: string;
  eventEndDate: string;
};

export function validateHackathonSubmissionSchedule(schedule: HackathonSubmissionSchedule): string | null {
  if (!schedule.registrationDeadline) return "Add the registration deadline.";
  if (!schedule.eventStartDate && !schedule.eventEndDate) return "Add at least one event date.";
  if (schedule.eventStartDate && schedule.eventEndDate && schedule.eventEndDate < schedule.eventStartDate) {
    return "The event end date cannot be before its start date.";
  }
  if (schedule.mode !== "online" && (!schedule.city.trim() || !schedule.state.trim())) {
    return "Add both the city and state for in-person or hybrid events.";
  }
  return null;
}

export function indiaDateToIso(date: string, endOfDay = false): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) return null;

  const time = endOfDay ? "23:59:59" : "00:00:00";
  const parsed = new Date(`${date}T${time}+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}