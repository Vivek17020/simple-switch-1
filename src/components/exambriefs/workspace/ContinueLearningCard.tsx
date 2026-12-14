import { Link } from "react-router-dom";
import { PlayCircle, RotateCcw } from "lucide-react";
import { WorkspaceAttempt } from "@/hooks/use-exam-workspace";

interface Props {
  attempts: WorkspaceAttempt[];
  isLoading?: boolean;
}

export function ContinueLearningCard({ attempts, isLoading }: Props) {
  if (isLoading) {
    return <div className="h-28 animate-pulse rounded-xl bg-slate-100" />;
  }

  if (!attempts.length) {
    return (
      <section className="rounded-xl border border-dashed border-slate-300 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <PlayCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Continue learning
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Nothing in progress. Start a daily mix below, or pick a paper from one of your exam hubs.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <RotateCcw className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Continue learning
      </h2>
      <ul className="mt-3 space-y-2">
        {attempts.map((a) => (
          <li
            key={a.attempt_id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white px-4 py-3"
          >
            <div>
              <p className="text-sm font-medium text-slate-900">
                {a.exam_name || "Practice session"} · {a.mode.replace(/_/g, " ")}
              </p>
              <p className="text-xs text-slate-500">
                {a.total_questions} questions · started{" "}
                {a.started_at ? new Date(a.started_at).toLocaleDateString() : "recently"}
              </p>
            </div>
            <Link
              to={`/exambriefs/${a.exam_slug || "practice"}/practice/${a.attempt_id}`}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <PlayCircle className="h-4 w-4" aria-hidden="true" /> Resume
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default ContinueLearningCard;
