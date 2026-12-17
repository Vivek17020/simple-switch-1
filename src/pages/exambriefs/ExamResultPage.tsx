import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { useMemo, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  MinusCircle,
  Target,
  TrendingDown,
  XCircle,
} from "lucide-react";
import { useExam } from "@/hooks/use-exams";
import { useAuth } from "@/hooks/use-auth";
import {
  PracticeQuestion,
  useAttemptBundle,
  useExamSettings,
  usePaperQuestions,
  useQuestionBookmarks,
  useToggleBookmark,
} from "@/hooks/use-exam-practice";
import {
  DEFAULT_EXAM_SETTINGS,
  ScoredQuestion,
  formatDuration,
  scoreAttempt,
} from "@/lib/exam-scoring";
import { readGuestAttempt } from "@/lib/exam-guest-attempt";

const OPTION_KEYS = ["a", "b", "c", "d"] as const;
type ReviewFilter = "all" | "wrong" | "skipped" | "correct";

export default function ExamResultPage() {
  const { examSlug, attemptId } = useParams();
  const { user } = useAuth();
  const isGuest = attemptId === "guest";

  const { data: exam } = useExam(examSlug);
  const { data: settings = DEFAULT_EXAM_SETTINGS } = useExamSettings(exam?.id);
  const { data: bundle, isLoading: bundleLoading } = useAttemptBundle(isGuest ? undefined : attemptId);

  const guest = useMemo(() => (isGuest ? readGuestAttempt() : null), [isGuest]);
  const { data: guestQuestions = [], isLoading: guestLoading } = usePaperQuestions(
    isGuest ? guest?.paperId : undefined
  );

  const questions: PracticeQuestion[] = useMemo(() => {
    if (isGuest) {
      const ids = new Set(guest?.questionIds || []);
      return guestQuestions.filter((q) => ids.has(q.id));
    }
    return bundle?.questions || [];
  }, [isGuest, guest, guestQuestions, bundle]);

  const answerMap = useMemo(() => {
    const map = new Map<string, { selected: string | null; time: number }>();
    if (isGuest) {
      for (const a of guest?.answers || []) map.set(a.id, { selected: a.selected, time: a.time });
    } else {
      for (const a of bundle?.answers || []) {
        map.set(a.question_id as string, {
          selected: (a.selected_option as string) || null,
          time: (a.time_spent_seconds as number) || 0,
        });
      }
    }
    return map;
  }, [isGuest, guest, bundle]);

  const scored: ScoredQuestion[] = useMemo(
    () =>
      questions.map((q) => ({
        id: q.id,
        subject: q.subject,
        topic: q.topic,
        correct_option: (q.correct_option || "").toLowerCase() || null,
        selected_option: answerMap.get(q.id)?.selected ?? null,
        time_spent_seconds: answerMap.get(q.id)?.time || 0,
      })),
    [questions, answerMap]
  );

  const result = useMemo(() => scoreAttempt(scored, settings), [scored, settings]);
  const totalTime = isGuest
    ? guest?.timeSpent || result.timeSpent
    : (bundle?.attempt?.time_spent_seconds as number) || result.timeSpent;

  const { data: bookmarked } = useQuestionBookmarks(questions.map((q) => q.id));
  const toggleBookmark = useToggleBookmark();
  const [filter, setFilter] = useState<ReviewFilter>("all");

  const paperId = isGuest ? guest?.paperId : ((bundle?.attempt?.paper_id as string) || undefined);
  const loading = isGuest ? guestLoading : bundleLoading;

  const filtered = useMemo(() => {
    return questions.filter((q) => {
      const selected = answerMap.get(q.id)?.selected ?? null;
      const correct = (q.correct_option || "").toLowerCase();
      if (filter === "wrong") return !!selected && selected !== correct;
      if (filter === "skipped") return !selected;
      if (filter === "correct") return selected === correct;
      return true;
    });
  }, [questions, answerMap, filter]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 animate-pulse space-y-4">
        <div className="h-8 w-1/2 rounded bg-slate-200" />
        <div className="h-48 rounded bg-slate-200" />
      </div>
    );
  }

  if (!questions.length) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Helmet>
          <title>Result unavailable | ExamBriefs</title>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        <h1 className="text-2xl font-bold text-slate-900">This result is no longer available</h1>
        <p className="mt-2 text-slate-600">
          Guest results are kept only for the current browser session.{" "}
          {!user && (
            <>
              <Link to="/auth" className="text-emerald-700 underline">
                Sign in
              </Link>{" "}
              to save every attempt.
            </>
          )}
        </p>
        <Link to={`/exambriefs/${examSlug}`} className="mt-4 inline-block text-emerald-700 underline">
          Back to the exam hub
        </Link>
      </div>
    );
  }

  const weakest = result.weakTopics[0]?.name || result.byTopic[result.byTopic.length - 1]?.name;

  return (
    <>
      <Helmet>
        <title>{`Your result · ${exam?.exam_name || "ExamBriefs"}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <nav className="mb-4 text-sm text-slate-500">
          <Link to="/exambriefs" className="hover:text-emerald-700">
            ExamBriefs
          </Link>
          {exam && (
            <>
              <span className="mx-2">/</span>
              <Link to={`/exambriefs/${exam.slug}`} className="hover:text-emerald-700">
                {exam.exam_name}
              </Link>
            </>
          )}
          <span className="mx-2">/</span>
          <span className="text-slate-800">Result</span>
        </nav>

        <h1 className="text-3xl font-bold text-slate-900">Your result</h1>
        <p className="mt-1 text-slate-600">
          {exam?.exam_name ? `${exam.exam_name} · ` : ""}
          {result.total} questions
          {isGuest ? " · practised as a guest, this result is not saved" : ""}
        </p>

        {/* Score summary */}
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Score"
            value={`${result.marks} / ${result.maxMarks}`}
            hint={settings.negative_marking > 0 ? `After −${settings.negative_marking} per wrong answer` : "No negative marking"}
            tone="emerald"
          />
          <Stat label="Accuracy" value={`${result.accuracy}%`} hint={`${result.correct} correct of ${result.correct + result.wrong} attempted`} icon={<Target className="h-4 w-4" />} />
          <Stat label="Time taken" value={formatDuration(totalTime)} hint={result.total ? `${Math.round(totalTime / result.total)}s per question` : ""} icon={<Clock className="h-4 w-4" />} />
          <Stat
            label="Outcome"
            value={result.passed === null ? "—" : result.passed ? "Passed" : "Below cut off"}
            hint={settings.passing_marks == null ? "No passing mark configured" : `Passing marks: ${settings.passing_marks}`}
          />
        </section>

        <section className="mt-4 grid gap-4 sm:grid-cols-3">
          <Count label="Correct" value={result.correct} icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />} />
          <Count label="Wrong" value={result.wrong} icon={<XCircle className="h-4 w-4 text-rose-600" />} />
          <Count label="Skipped" value={result.skipped} icon={<MinusCircle className="h-4 w-4 text-slate-500" />} />
        </section>

        {/* Subject accuracy */}
        {result.bySubject.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900">Subject-wise accuracy</h2>
            <ul className="mt-4 space-y-3">
              {result.bySubject.map((s) => (
                <li key={s.name}>
                  <div className="flex justify-between text-sm text-slate-700">
                    <span>{s.name}</span>
                    <span className="text-slate-500">
                      {s.correct}/{s.total} · {s.accuracy}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${s.accuracy >= 60 ? "bg-emerald-500" : "bg-amber-500"}`}
                      style={{ width: `${Math.max(2, s.accuracy)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Weak topics */}
        {result.weakTopics.length > 0 && (
          <section className="mt-10 rounded-xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-amber-900">
              <TrendingDown className="h-5 w-5" aria-hidden="true" /> Topics to revise first
            </h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {result.weakTopics.map((t) => (
                <li key={t.name} className="rounded-full bg-white px-3 py-1 text-xs text-amber-900 ring-1 ring-amber-200">
                  {t.name} · {t.accuracy}%
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* What next */}
        <section className="mt-10 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Continue learning</h2>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            {exam && weakest && (
              <Link
                to={`/exambriefs/${exam.slug}?mode=topic&topic=${encodeURIComponent(weakest)}`}
                className="rounded-md bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700"
              >
                Topic test on {weakest}
              </Link>
            )}
            {exam && user && (
              <Link
                to={`/exambriefs/${exam.slug}?mode=mistakes`}
                className="rounded-md border border-emerald-600 px-4 py-2 font-medium text-emerald-700 hover:bg-emerald-50"
              >
                Revise your mistakes
              </Link>
            )}
            {exam && (
              <Link to={`/exambriefs/${exam.slug}/papers`} className="rounded-md border border-slate-300 px-4 py-2 hover:border-emerald-400">
                Try another paper
              </Link>
            )}
            {exam && paperId && (
              <Link to={`/exambriefs/${exam.slug}/papers/${paperId}`} className="rounded-md border border-slate-300 px-4 py-2 hover:border-emerald-400">
                Re-attempt this paper
              </Link>
            )}
            {exam && (
              <Link to={`/exambriefs/${exam.slug}`} className="rounded-md border border-slate-300 px-4 py-2 hover:border-emerald-400">
                Back to {exam.exam_name} hub
              </Link>
            )}
          </div>
          {!user && (
            <p className="mt-3 text-sm text-slate-500">
              <Link to="/auth" className="text-emerald-700 underline">
                Create a free account
              </Link>{" "}
              to save attempts, bookmark questions and revise your mistakes later.
            </p>
          )}
        </section>

        {/* Solutions */}
        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-slate-900">Solutions</h2>
            <div className="flex flex-wrap gap-2">
              {(["all", "wrong", "skipped", "correct"] as ReviewFilter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`rounded-full border px-3 py-1 text-xs capitalize ${
                    filter === f ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-slate-700"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
              Nothing in this filter — try another one.
            </p>
          ) : (
            <ol className="mt-4 space-y-4">
              {filtered.map((q) => {
                const selected = answerMap.get(q.id)?.selected ?? null;
                const correct = (q.correct_option || "").toLowerCase();
                const state = !selected ? "skipped" : selected === correct ? "correct" : "wrong";
                const isBookmarked = bookmarked?.has(q.id) ?? false;
                return (
                  <li key={q.id} className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs uppercase tracking-wide text-slate-500">
                        Q{q.question_number} · {q.subject || "General"}
                        {q.topic ? ` · ${q.topic}` : ""}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs capitalize ${
                            state === "correct"
                              ? "bg-emerald-100 text-emerald-800"
                              : state === "wrong"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {state}
                        </span>
                        {user && (
                          <button
                            onClick={() =>
                              toggleBookmark.mutate({ questionId: q.id, examId: exam?.id ?? null, bookmarked: isBookmarked })
                            }
                            aria-pressed={isBookmarked}
                            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark this question"}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
                              isBookmarked ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-300 text-slate-600"
                            }`}
                          >
                            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> {isBookmarked ? "Saved" : "Save"}
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="whitespace-pre-line text-slate-900">{q.question_text}</p>

                    <ul className="mt-3 space-y-1.5 text-sm">
                      {OPTION_KEYS.map((key) => {
                        const text = q[`option_${key}` as const];
                        if (!text) return null;
                        const isCorrect = key === correct;
                        const isChosen = key === selected;
                        return (
                          <li
                            key={key}
                            className={`flex items-start gap-2 rounded-md border p-2 ${
                              isCorrect
                                ? "border-emerald-400 bg-emerald-50"
                                : isChosen
                                ? "border-rose-300 bg-rose-50"
                                : "border-slate-200"
                            }`}
                          >
                            <span className="mt-0.5 text-xs font-semibold uppercase text-slate-600">{key}</span>
                            <span className="text-slate-800">{text}</span>
                            {isCorrect && <span className="ml-auto text-xs text-emerald-700">Correct</span>}
                            {isChosen && !isCorrect && <span className="ml-auto text-xs text-rose-700">Your answer</span>}
                          </li>
                        );
                      })}
                    </ul>

                    {(q.explanation || q.shortcut || q.formula_used) && (
                      <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                        {q.explanation && (
                          <p>
                            <span className="font-semibold text-slate-900">Explanation: </span>
                            {q.explanation}
                          </p>
                        )}
                        {q.shortcut && (
                          <p>
                            <span className="font-semibold text-slate-900">Shortcut: </span>
                            {q.shortcut}
                          </p>
                        )}
                        {q.formula_used && (
                          <p>
                            <span className="font-semibold text-slate-900">Formula: </span>
                            {q.formula_used}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

function Stat({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "emerald";
}) {
  return (
    <div className={`rounded-xl border p-4 ${tone === "emerald" ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"}`}>
      <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-slate-500">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Count({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      {icon}
      <div>
        <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
        <p className="text-lg font-semibold text-slate-900">{value}</p>
      </div>
    </div>
  );
}
