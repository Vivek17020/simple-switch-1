import { CalendarCheck } from "lucide-react";
import { format } from "date-fns";

interface UpdatedBadgeProps {
  /** Exam cycle the page currently covers, e.g. "2027". */
  cycle: string;
  /** ISO timestamps of the listed records; the newest one is shown as the last-updated date. */
  dates?: (string | null | undefined)[];
}

/** Newest valid date in a list of ISO strings, or null when none is usable. */
export function latestDate(dates: (string | null | undefined)[] = []): Date | null {
  let latest: Date | null = null;
  for (const value of dates) {
    if (!value) continue;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) continue;
    if (!latest || parsed > latest) latest = parsed;
  }
  return latest;
}

export function UpdatedBadge({ cycle, dates }: UpdatedBadgeProps) {
  const latest = latestDate(dates);
  return (
    <p className="mx-auto mb-6 flex w-fit flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-xs font-semibold text-primary">
      <CalendarCheck className="h-4 w-4" aria-hidden="true" />
      <span>Updated for {cycle} exam cycles</span>
      {latest && (
        <span className="font-medium text-muted-foreground">
          · Last updated{" "}
          <time dateTime={latest.toISOString()}>{format(latest, "d MMM yyyy")}</time>
        </span>
      )}
    </p>
  );
}
