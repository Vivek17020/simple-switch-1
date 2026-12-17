import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BookmarkCheck, Layers, ListChecks, PlayCircle, RotateCcw, Target } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "@/hooks/use-toast";
import type { ExamMaster } from "@/hooks/use-exams";
import { useExamSettings, usePracticePool, useStartAttempt } from "@/hooks/use-exam-practice";
import { PRACTICE_MODE_LABELS, PracticeMode } from "@/lib/exam-scoring";

interface Props {
  exam: ExamMaster;
  /** Paper ids that belong to this exam. Empty means nothing to practise yet. */
  paperIds: string[];
  /** Full paper is offered on the paper detail page instead. */
  hideFullPaper?: boolean;
  className?: string;
}

const MODE_ICONS: Record<PracticeMode, typeof Target> = {
  full_paper: PlayCircle,
  section: Layers,
  topic: Target,
  mistakes: RotateCcw,
  bookmarks: BookmarkCheck,
};

const MODE_HINTS: Record<PracticeMode, string> = {
  full_paper: "Attempt a complete paper under timed conditions",
  section: "Practise one section of the paper at a time",
  topic: "Drill a single topic until it is solid",
  mistakes: "Only the questions you got wrong before",
  bookmarks: "The questions you saved while practising",
};

/**
 * Entry point for every practice mode except the full paper, which starts from
 * the paper detail page. Pools come from the shared usePracticePool hook.
 */
export function PracticeModes({ exam, paperIds, hideFullPaper, className }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { data: settings } = useExamSettings(exam.id);
  const startAttempt = useStartAttempt();

  const [mode, setMode] = useState<PracticeMode | null>(null);
  const [bucket, setBucket] = useState<string>("");

  // Deep links from the result screen: ?mode=topic&topic=Percentage
  useEffect(() => {
    const m = params.get("mode") as PracticeMode | null;
    if (m && ["topic", "section", "mistakes", "bookmarks"].includes(m)) {
      setMode(m);
      const t = params.get("topic") || params.get("subject");
      if (t) setBucket(t);
    }
  }, [params]);

  const poolMode: PracticeMode = mode && mode !== "full_paper" ? mode : "topic";
  const { data: pool = [], isLoading: poolLoading } = usePracticePool(poolMode, paperIds, {});

  const topics = useMemo(() => {
    const map = new Map<string, number>();
    pool.forEach((q) => {
      const t = (mode === "section" ? q.subject : q.topic) || "General";
      map.set(t, (map.get(t) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [pool, mode]);

  const selection = useMemo(() => {
    if (mode === "mistakes" || mode === "bookmarks") return pool;
    if (!bucket) return [];
    return pool.filter((q) => ((mode === "section" ? q.subject : q.topic) || "General") === bucket);
  }, [pool, mode, bucket]);

  const sectionsConfigured = Array.isArray(settings?.sections) && (settings?.sections as unknown[]).length > 0;

  const available: PracticeMode[] = [
    ...(hideFullPaper ? [] : (["full_paper"] as PracticeMode[])),
    ...(sectionsConfigured ? (["section"] as PracticeMode[]) : []),
    "topic",
    "mistakes",
    "bookmarks",
  ];

  const start = async () => {
    if (!mode || !selection.length) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    try {
      const id = await startAttempt.mutateAsync({
        paperId: selection[0].paper_id || paperIds[0],
        examId: exam.id,
        mode,
        filters: bucket ? { [mode === "section" ? "subject" : "topic"]: bucket } : {},
        questionIds: selection.map((q) => q.id),
      });
      navigate(`/exambriefs/${exam.slug}/practice/${id}`);
    } catch {
      toast({ title: "Could not start this practice set", description: "Please try again.", variant: "destructive" });
    }
  };

  return (
    <section className={className}>
      <h2 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
        <ListChecks className="h-5 w-5 text-emerald-600" aria-hidden="true" /> Practice modes
      </h2>
      <p className="mt-1 text-sm text-slate-600">Pick how you want to practise {exam.exam_name}.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {available.map((m) => {
          const Icon = MODE_ICONS[m];
          const isActive = mode === m;
          return (
            <button
              key={m}
              onClick={() => {
                if (m === "full_paper") {
                  navigate(`/exambriefs/${exam.slug}/papers`);
                  return;
                }
                setMode(m);
                setBucket("");
              }}
              className={`rounded-lg border p-4 text-left transition ${
                isActive ? "border-emerald-600 bg-emerald-50" : "border-slate-200 bg-white hover:border-emerald-300"
              }`}
            >
              <span className="flex items-center gap-2 font-medium text-slate-900">
                <Icon className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                {PRACTICE_MODE_LABELS[m]}
              </span>
              <span className="mt-1 block text-xs text-slate-500">{MODE_HINTS[m]}</span>
            </button>
          );
        })}
      </div>

      {mode && mode !== "full_paper" && (
        <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
          {paperIds.length === 0 && mode !== "bookmarks" ? (
            <p className="text-sm text-slate-600">
              No reviewed questions are available for {exam.exam_name} yet, so this mode has nothing to serve. Papers are
              added regularly — check back soon.
            </p>
          ) : poolLoading ? (
            <div className="h-16 animate-pulse rounded bg-slate-100" />
          ) : !user && (mode === "mistakes" || mode === "bookmarks") ? (
            <p className="text-sm text-slate-600">
              Sign in to use {PRACTICE_MODE_LABELS[mode].toLowerCase()} — it needs your saved attempt history.
            </p>
          ) : pool.length === 0 ? (
            <p className="text-sm text-slate-600">
              {mode === "mistakes"
                ? "No mistakes recorded yet. Attempt a paper first and every wrong answer lands here."
                : mode === "bookmarks"
                ? "You have not bookmarked any questions yet. Star questions while practising and they collect here."
                : "No reviewed questions available for this mode yet."}
            </p>
          ) : (
            <>
              {(mode === "topic" || mode === "section") && (
                <div className="flex flex-wrap gap-2">
                  {topics.map(([name, count]) => (
                    <button
                      key={name}
                      onClick={() => setBucket(name)}
                      className={`rounded-full border px-3 py-1 text-xs ${
                        bucket === name ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-slate-700"
                      }`}
                    >
                      {name} · {count}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={start}
                  disabled={!selection.length || startAttempt.isPending}
                  className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  {startAttempt.isPending ? "Starting…" : `Start ${PRACTICE_MODE_LABELS[mode].toLowerCase()}`}
                </button>
                <span className="text-sm text-slate-600">
                  {selection.length
                    ? `${selection.length} questions selected`
                    : (mode === "topic" || mode === "section")
                    ? "Choose one to begin"
                    : ""}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export default PracticeModes;
