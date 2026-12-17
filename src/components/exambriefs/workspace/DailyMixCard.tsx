import { useNavigate } from "react-router-dom";
import { Shuffle, Sparkles } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { ExamMaster } from "@/hooks/use-exams";
import { useStartAttempt } from "@/hooks/use-exam-practice";
import { useAuth } from "@/hooks/use-auth";
import { useBuildDailyMix, useDailyMixConfig } from "@/hooks/use-exam-workspace";
import { trackFunnelStep } from "@/lib/exam-funnel";

interface Props {
  exams: ExamMaster[];
}

export function DailyMixCard({ exams }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: config } = useDailyMixConfig();
  const build = useBuildDailyMix();
  const startAttempt = useStartAttempt();

  const busy = build.isPending || startAttempt.isPending;

  const start = async () => {
    if (!config) return;
    if (!exams.length) {
      toast({ title: "Pick your exams first", description: "Choose the exams you are preparing for to get a daily mix." });
      return;
    }
    try {
      const mix = await build.mutateAsync({ exams, config });
      const attemptId = await startAttempt.mutateAsync({
        paperId: mix.paperId!,
        examId: mix.examId,
        mode: "daily_mix" as never,
        filters: { source: "daily_mix", composition: mix.composition },
        questionIds: mix.questionIds,
      });
      const slug = exams.find((e) => e.id === mix.examId)?.slug || exams[0].slug;
      trackFunnelStep({ step: "practice_start", userId: user?.id, examId: mix.examId });
      navigate(`/exambriefs/${slug}/practice/${attemptId}`);
    } catch (err) {
      const message =
        (err as Error)?.message === "NO_QUESTIONS"
          ? "No reviewed questions are available for your exams yet. Papers are added regularly."
          : "Please try again in a moment.";
      toast({ title: "Could not build today's mix", description: message, variant: "destructive" });
    }
  };

  const total = config?.total_questions ?? 10;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Daily mix
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        A {total}-question set built for you today: weak topics first, then past mistakes, bookmarks and revision.
      </p>

      {config && (
        <ul className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
          {[
            ["Weak topics", config.weak_topics_weight],
            ["Mistakes", config.mistakes_weight],
            ["Bookmarks", config.bookmarks_weight],
            ["Revision", config.random_revision_weight],
          ]
            .filter(([, w]) => Number(w) > 0)
            .map(([label, w]) => (
              <li key={label as string} className="rounded-full border border-slate-200 px-2.5 py-1">
                {label} · {w}
              </li>
            ))}
        </ul>
      )}

      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="mt-4 inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        <Shuffle className="h-4 w-4" aria-hidden="true" />
        {busy ? "Building…" : `Start today's ${total} questions`}
      </button>
    </section>
  );
}

export default DailyMixCard;
