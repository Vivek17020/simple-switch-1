/** Guest attempts are kept in sessionStorage only — nothing is written to the database. */
export const GUEST_ATTEMPT_KEY = "exambriefs:guest-attempt";

export interface GuestAttempt {
  examSlug: string;
  paperId: string;
  questionIds: string[];
  answers: { id: string; selected: string | null; time: number }[];
  timeSpent: number;
  submittedAt: string;
}

export function readGuestAttempt(): GuestAttempt | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(GUEST_ATTEMPT_KEY);
    return raw ? (JSON.parse(raw) as GuestAttempt) : null;
  } catch {
    return null;
  }
}

export function clearGuestAttempt(): void {
  try {
    sessionStorage.removeItem(GUEST_ATTEMPT_KEY);
  } catch {
    /* ignore */
  }
}
