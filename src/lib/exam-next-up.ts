import type { LucideIcon } from "lucide-react";
import { Bell, BookMarked, CalendarClock, FileText, PlayCircle, Shuffle, Target } from "lucide-react";
import type { WorkspaceData } from "@/hooks/use-exam-workspace";

export interface NextUpItem {
  id: string;
  score: number;
  title: string;
  detail: string;
  cta: string;
  href: string;
  icon: LucideIcon;
  tone: "urgent" | "default";
}

type Generator = (data: WorkspaceData) => NextUpItem[];

/** Priority scores — higher wins. Adding a source means adding a generator. */
export const PRIORITY = {
  incompletePaper: 100,
  examTomorrow: 95,
  newNotification: 90,
  weakTopic: 80,
  dailyMix: 70,
  bookmarks: 60,
  latestPaper: 50,
} as const;

const incompletePaper: Generator = (d) =>
  d.continuing.slice(0, 2).map((a) => ({
    id: `attempt-${a.attempt_id}`,
    score: PRIORITY.incompletePaper,
    title: `Finish ${a.exam_name || "your practice"}`,
    detail: `${a.total_questions} questions · ${a.mode.replace(/_/g, " ")} in progress`,
    cta: "Resume",
    href: `/exambriefs/${a.exam_slug || "practice"}/practice/${a.attempt_id}`,
    icon: PlayCircle,
    tone: "urgent" as const,
  }));

const examTomorrow: Generator = (d) =>
  d.timeline
    .filter((t) => {
      if (!t.event_date) return false;
      const days = Math.ceil((new Date(t.event_date).getTime() - Date.now()) / 86400000);
      return days >= 0 && days <= 3;
    })
    .slice(0, 2)
    .map((t) => ({
      id: `date-${t.id}`,
      score: PRIORITY.examTomorrow,
      title: `${t.label} — ${t.exam_name || "your exam"}`,
      detail: new Date(t.event_date!).toLocaleDateString(),
      cta: "Open hub",
      href: `/exambriefs/${t.exam_slug || ""}`,
      icon: CalendarClock,
      tone: "urgent" as const,
    }));

const newNotification: Generator = (d) =>
  d.updates
    .filter((u) => u.published_at && Date.now() - new Date(u.published_at).getTime() < 2 * 86400000)
    .slice(0, 2)
    .map((u) => ({
      id: `update-${u.id}`,
      score: PRIORITY.newNotification,
      title: u.title,
      detail: `New ${u.content_type.replace(/_/g, " ")} for your exams`,
      cta: "Read",
      href: `/article/${u.slug}`,
      icon: Bell,
      tone: "default" as const,
    }));

const weakTopic: Generator = (d) => {
  const scored = d.history
    .filter((a) => a.total_questions >= 5)
    .map((a) => ({ a, acc: a.correct_answers / a.total_questions }))
    .sort((x, y) => x.acc - y.acc);
  const worst = scored[0];
  if (!worst || worst.acc >= 0.7) return [];
  return [
    {
      id: `weak-${worst.a.attempt_id}`,
      score: PRIORITY.weakTopic,
      title: `Revise ${worst.a.exam_name || "your weakest area"}`,
      detail: `Last score ${Math.round(worst.acc * 100)}% — worth another pass`,
      cta: "Practise",
      href: `/exambriefs/${worst.a.exam_slug || ""}`,
      icon: Target,
      tone: "default" as const,
    },
  ];
};

const dailyMix: Generator = (d) => [
  {
    id: "daily-mix",
    score: PRIORITY.dailyMix,
    title: `Today's daily mix · ${d.mixConfig.total_questions} questions`,
    detail: "Weak topics first, then mistakes, bookmarks and revision",
    cta: "Start",
    href: "#daily-mix",
    icon: Shuffle,
    tone: "default" as const,
  },
];

const bookmarks: Generator = (d) =>
  d.bookmarks.length
    ? [
        {
          id: "bookmarks",
          score: PRIORITY.bookmarks,
          title: `Review ${d.bookmarks.length} bookmarked question${d.bookmarks.length === 1 ? "" : "s"}`,
          detail: "Questions you saved for later",
          cta: "Review",
          href: "#daily-mix",
          icon: BookMarked,
          tone: "default" as const,
        },
      ]
    : [];

const latestPaper: Generator = (d) =>
  d.exams.slice(0, 1).map((e) => ({
    id: `papers-${e.id}`,
    score: PRIORITY.latestPaper,
    title: `Latest ${e.exam_name} papers`,
    detail: "Attempt a previous year paper end to end",
    cta: "Browse",
    href: `/exambriefs/${e.slug}/papers`,
    icon: FileText,
    tone: "default" as const,
  }));

const GENERATORS: Generator[] = [
  incompletePaper,
  examTomorrow,
  newNotification,
  weakTopic,
  dailyMix,
  bookmarks,
  latestPaper,
];

export function buildNextUp(data: WorkspaceData, limit = 5): NextUpItem[] {
  return GENERATORS.flatMap((g) => {
    try {
      return g(data);
    } catch {
      return [];
    }
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
