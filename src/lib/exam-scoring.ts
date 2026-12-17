/**
 * Scoring rules for the ExamBriefs practice engine.
 * Nothing is hardcoded per exam — rules come from the exam_settings table,
 * with safe defaults when an exam has no row yet.
 */

export interface ExamSettings {
  marks_per_question: number;
  negative_marking: number;
  partial_marking: boolean;
  sections: unknown;
  section_timer: boolean;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  passing_marks: number | null;
  default_duration_minutes: number | null;
}

export const DEFAULT_EXAM_SETTINGS: ExamSettings = {
  marks_per_question: 1,
  negative_marking: 0,
  partial_marking: false,
  sections: [],
  section_timer: false,
  shuffle_questions: false,
  shuffle_options: false,
  passing_marks: null,
  default_duration_minutes: null,
};

export const PRACTICE_MODES = [
  "full_paper",
  "section",
  "topic",
  "mistakes",
  "bookmarks",
] as const;

export type PracticeMode = (typeof PRACTICE_MODES)[number];

export const PRACTICE_MODE_LABELS: Record<PracticeMode, string> = {
  full_paper: "Full paper",
  section: "Section test",
  topic: "Topic test",
  mistakes: "Mistake revision",
  bookmarks: "Bookmarked questions",
};

export type AttemptState =
  | "created"
  | "in_progress"
  | "paused"
  | "submitted"
  | "reviewed";

export interface ScoredQuestion {
  id: string;
  subject: string | null;
  topic: string | null;
  correct_option: string | null;
  selected_option: string | null;
  time_spent_seconds: number;
}

export interface AttemptScore {
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  marks: number;
  maxMarks: number;
  accuracy: number;
  timeSpent: number;
  bySubject: BucketStat[];
  byTopic: BucketStat[];
  weakTopics: BucketStat[];
  passed: boolean | null;
}

export interface BucketStat {
  name: string;
  total: number;
  correct: number;
  wrong: number;
  accuracy: number;
}

function bucket(rows: ScoredQuestion[], key: "subject" | "topic"): BucketStat[] {
  const map = new Map<string, BucketStat>();
  for (const r of rows) {
    const name = (r[key] || "General").trim() || "General";
    const stat = map.get(name) || { name, total: 0, correct: 0, wrong: 0, accuracy: 0 };
    stat.total += 1;
    if (r.selected_option) {
      if (r.selected_option === r.correct_option) stat.correct += 1;
      else stat.wrong += 1;
    }
    map.set(name, stat);
  }
  return Array.from(map.values())
    .map((s) => ({ ...s, accuracy: s.total ? Math.round((s.correct / s.total) * 100) : 0 }))
    .sort((a, b) => b.total - a.total);
}

export function scoreAttempt(
  questions: ScoredQuestion[],
  settings: ExamSettings = DEFAULT_EXAM_SETTINGS
): AttemptScore {
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  let timeSpent = 0;

  for (const q of questions) {
    timeSpent += q.time_spent_seconds || 0;
    if (!q.selected_option) skipped += 1;
    else if (q.selected_option === q.correct_option) correct += 1;
    else wrong += 1;
  }

  const marks = correct * settings.marks_per_question - wrong * settings.negative_marking;
  const maxMarks = questions.length * settings.marks_per_question;
  const attempted = correct + wrong;
  const byTopic = bucket(questions, "topic");

  return {
    total: questions.length,
    correct,
    wrong,
    skipped,
    marks: Math.round(marks * 100) / 100,
    maxMarks: Math.round(maxMarks * 100) / 100,
    accuracy: attempted ? Math.round((correct / attempted) * 100) : 0,
    timeSpent,
    bySubject: bucket(questions, "subject"),
    byTopic,
    weakTopics: byTopic.filter((t) => t.accuracy < 60 && t.total > 0).slice(0, 5),
    passed:
      settings.passing_marks == null ? null : marks >= Number(settings.passing_marks),
  };
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}
