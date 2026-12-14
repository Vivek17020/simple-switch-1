import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { BarChart3, LayoutDashboard, Settings2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useWorkspaceData } from "@/hooks/use-exam-workspace";
import { GoalCard } from "@/components/exambriefs/workspace/GoalCard";
import { ContinueLearningCard } from "@/components/exambriefs/workspace/ContinueLearningCard";
import { DailyMixCard } from "@/components/exambriefs/workspace/DailyMixCard";
import { ExamTimelineCard } from "@/components/exambriefs/workspace/ExamTimelineCard";
import { ExamUpdatesCard } from "@/components/exambriefs/workspace/ExamUpdatesCard";
import { ExamPreferencePicker } from "@/components/exambriefs/workspace/ExamPreferencePicker";
import { NextUpQueue } from "@/components/exambriefs/workspace/NextUpQueue";
import { EmptyState } from "@/components/exambriefs/workspace/EmptyState";
import { trackFunnelStep } from "@/lib/exam-funnel";

const BASE = "https://www.thebulletinbriefs.in";

export default function ExamDashboardPage() {
  const { user } = useAuth();
  const { data: workspace, isLoading: workspaceLoading } = useWorkspaceData();
  const prefs = workspace?.preferences ?? [];
  const continuing = workspace?.continuing ?? [];
  const history = workspace?.history ?? [];
  const [editingExams, setEditingExams] = useState(false);

  useEffect(() => {
    if (user) trackFunnelStep({ step: "dashboard", userId: user.id });
  }, [user]);

  const exams = useMemo(() => prefs.map((p) => p.exam).filter((e): e is NonNullable<typeof e> => !!e), [prefs]);
  const primaryExamName = prefs.find((p) => p.is_primary)?.exam?.exam_name ?? exams[0]?.exam_name ?? null;
  const examIds = exams.map((e) => e.id);

  const head = (
    <Helmet>
      <title>My Workspace — ExamBriefs | TheBulletinBriefs</title>
      <meta
        name="description"
        content="Your ExamBriefs workspace: daily practice goals, a personalised daily mix, exam timelines, notifications and attempt history for the exams you follow."
      />
      <meta name="robots" content="noindex, follow" />
      <link rel="canonical" href={`${BASE}/exambriefs/dashboard`} />
    </Helmet>
  );

  if (!user) {
    return (
      <>
        {head}
        <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
          <LayoutDashboard className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Your ExamBriefs workspace</h1>
          <p className="mt-2 text-slate-600">
            Sign in to track daily goals, resume practice where you left off and get a daily mix built from your weak
            topics.
          </p>
          <Link
            to="/auth"
            className="mt-6 inline-block rounded-md bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Sign in to continue
          </Link>
        </div>
      </>
    );
  }

  const needsOnboarding = !workspaceLoading && prefs.length === 0;

  return (
    <>
      {head}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <LayoutDashboard className="h-6 w-6 text-emerald-600" aria-hidden="true" /> My workspace
            </h1>
            <p className="mt-1 text-sm text-slate-600">Everything you should do next, in one place.</p>
          </div>
          {!needsOnboarding && (
            <button
              type="button"
              onClick={() => setEditingExams((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:border-emerald-400"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" /> {editingExams ? "Close" : "My exams"}
            </button>
          )}
        </header>

        {needsOnboarding ? (
          <ExamPreferencePicker />
        ) : (
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              {editingExams && <ExamPreferencePicker compact onDone={() => setEditingExams(false)} />}
              <NextUpQueue data={workspace} isLoading={workspaceLoading} />
              <ContinueLearningCard attempts={continuing} isLoading={workspaceLoading} />
              <div id="daily-mix">
                <DailyMixCard exams={exams} />
              </div>
              <GoalCard />

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <BarChart3 className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Recent attempts
                </h2>
                {history.length === 0 ? (
                  <EmptyState
                    className="mt-3"
                    title="No finished attempts yet"
                    description="Complete a practice set and your scores and accuracy will build up here."
                    actionLabel="Start today's mix"
                    actionHref="/exambriefs/dashboard#daily-mix"
                  />
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100">
                    {history.map((a) => (
                      <li key={a.attempt_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-slate-900">
                            {a.exam_name || "Practice"} · {a.mode.replace(/_/g, " ")}
                          </p>
                          <p className="text-xs text-slate-500">
                            {a.correct_answers}/{a.total_questions} correct
                            {a.completed_at ? ` · ${new Date(a.completed_at).toLocaleDateString()}` : ""}
                          </p>
                        </div>
                        <Link
                          to={`/exambriefs/${a.exam_slug || "practice"}/result/${a.attempt_id}`}
                          className="text-sm font-medium text-emerald-700 hover:underline"
                        >
                          View result
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <aside className="space-y-5">
              <ExamTimelineCard examIds={examIds} />
              <ExamUpdatesCard examIds={examIds} primaryExamName={primaryExamName} />
              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900">Your exam hubs</h2>
                <ul className="mt-3 space-y-2">
                  {exams.map((e) => (
                    <li key={e.id}>
                      <Link
                        to={`/exambriefs/${e.slug}`}
                        className="block rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 hover:border-emerald-400 hover:text-emerald-700"
                      >
                        {e.exam_name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
