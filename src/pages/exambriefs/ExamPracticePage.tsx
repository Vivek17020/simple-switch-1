import { Helmet } from "react-helmet-async";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Clock, Flag } from "lucide-react";
import { useExam } from "@/hooks/use-exams";
import { useAuth } from "@/hooks/use-auth";
import {
  PracticeQuestion,
  useAttemptBundle,
  useExamSettings,
  usePaperQuestions,
  usePauseAttempt,
  useQuestionBookmarks,
  useSaveAnswer,
  useSubmitAttempt,
  useToggleBookmark,
} from "@/hooks/use-exam-practice";
import { DEFAULT_EXAM_SETTINGS, formatDuration, ScoredQuestion } from "@/lib/exam-scoring";
import { GUEST_ATTEMPT_KEY, GuestAttempt } from "@/lib/exam-guest-attempt";
import { usePaperScoring } from "@/hooks/use-paper-scoring";

type AnswerState = Record<string, { selected: string | null; time: number; marked: boolean }>;

const OPTION_KEYS = ["a", "b", "c", "d"] as const;

export default function ExamPracticePage() {
  const { examSlug, attemptId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isGuest = attemptId === "guest";
  const guestPaperId = params.get("paperId") || undefined;
  const guestSubject = params.get("subject") || undefined;

  const { data: exam } = useExam(examSlug);
  const { data: examSettings = DEFAULT_EXAM_SETTINGS } = useExamSettings(exam?.id);
  const { data: bundle, isLoading: bundleLoading } = useAttemptBundle(isGuest ? undefined : attemptId);
  const { data: guestQuestions = [], isLoading: guestLoading } = usePaperQuestions(isGuest ? guestPaperId : undefined);

  const saveAnswer = useSaveAnswer();
  const submitAttempt = useSubmitAttempt();
  const pauseAttempt = usePauseAttempt();
  const toggleBookmark = useToggleBookmark();

  const questions: PracticeQuestion[] = useMemo(() => {
    if (isGuest) {
      return guestSubject ? guestQuestions.filter((q) => q.subject === guestSubject) : guestQuestions;
    }
    return bundle?.questions || [];
  }, [isGuest, guestQuestions, guestSubject, bundle]);

  const paperId = isGuest ? guestPaperId : (bundle?.attempt?.paper_id as string | undefined);
  const { data: paperScoring } = usePaperScoring(paperId);

  // A mock carries its own clock and marking scheme; otherwise the exam defaults apply.
  const settings = useMemo(() => ({
    ...examSettings,
    default_duration_minutes: paperScoring?.duration_minutes ?? examSettings.default_duration_minutes,
    marks_per_question: paperScoring?.marks_per_question ?? examSettings.marks_per_question,
    negative_marking: paperScoring?.negative_marking ?? examSettings.negative_marking,
  }), [examSettings, paperScoring]);

  const { data: bookmarked } = useQuestionBookmarks(questions.map((q) => q.id));

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerState>({});
  const [elapsed, setElapsed] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const hydrated = useRef(false);
  const questionStart = useRef(Date.now());

  // Restore saved answers when resuming a signed-in attempt.
  useEffect(() => {
    if (hydrated.current || isGuest || !bundle) return;
    const next: AnswerState = {};
    for (const a of bundle.answers) {
      next[a.question_id as string] = {
        selected: (a.selected_option as string) || null,
        time: (a.time_spent_seconds as number) || 0,
        marked: false,
      };
    }
    setAnswers(next);
    setElapsed((bundle.attempt?.time_spent_seconds as number) || 0);
    hydrated.current = true;
  }, [bundle, isGuest]);

  useEffect(() => {
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  const durationMinutes = settings.default_duration_minutes ?? null;
  const remaining = durationMinutes ? durationMinutes * 60 - elapsed : null;

  const current = questions[index];

  const commitTime = useCallback(() => {
    if (!current) return 0;
    const spent = Math.round((Date.now() - questionStart.current) / 1000);
    questionStart.current = Date.now();
    setAnswers((prev) => ({
      ...prev,
      [current.id]: {
        selected: prev[current.id]?.selected ?? null,
        marked: prev[current.id]?.marked ?? false,
        time: (prev[current.id]?.time || 0) + spent,
      },
    }));
    return spent;
  }, [current]);

  const goTo = (i: number) => {
    commitTime();
    setIndex(Math.max(0, Math.min(questions.length - 1, i)));
  };

  const select = (option: string) => {
    if (!current) return;
    const spent = Math.round((Date.now() - questionStart.current) / 1000);
    setAnswers((prev) => {
      const time = (prev[current.id]?.time || 0) + spent;
      const next = { ...prev, [current.id]: { selected: option, marked: prev[current.id]?.marked ?? false, time } };
      if (!isGuest && attemptId) {
        saveAnswer.mutate({
          attemptId,
          questionId: current.id,
          selectedOption: option,
          isCorrect: option === (current.correct_option || "").toLowerCase(),
          timeSpentSeconds: time,
        });
      }
      return next;
    });
    questionStart.current = Date.now();
  };

  const toggleMark = () => {
    if (!current) return;
    setAnswers((prev) => ({
      ...prev,
      [current.id]: {
        selected: prev[current.id]?.selected ?? null,
        time: prev[current.id]?.time || 0,
        marked: !(prev[current.id]?.marked ?? false),
      },
    }));
  };

  const buildScored = useCallback((): ScoredQuestion[] => {
    return questions.map((q) => ({
      id: q.id,
      subject: q.subject,
      topic: q.topic,
      correct_option: (q.correct_option || "").toLowerCase() || null,
      selected_option: answers[q.id]?.selected ?? null,
      time_spent_seconds: answers[q.id]?.time || 0,
    }));
  }, [questions, answers]);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    commitTime();
    const scored = buildScored();
    try {
      if (isGuest) {
        const payload: GuestAttempt = {
          examSlug: examSlug || "",
          paperId: guestPaperId || "",
          questionIds: questions.map((q) => q.id),
          answers: scored.map((s) => ({ id: s.id, selected: s.selected_option, time: s.time_spent_seconds })),
          timeSpent: elapsed,
          submittedAt: new Date().toISOString(),
        };
        sessionStorage.setItem(GUEST_ATTEMPT_KEY, JSON.stringify(payload));
        navigate(`/exambriefs/${examSlug}/result/guest`);
        return;
      }
      await submitAttempt.mutateAsync({
        attemptId: attemptId!,
        examId: exam?.id ?? null,
        settings,
        scored,
        timeSpent: elapsed,
      });
      navigate(`/exambriefs/${examSlug}/result/${attemptId}`);
    } finally {
      setSubmitting(false);
    }
  }, [submitting, commitTime, buildScored, isGuest, examSlug, guestPaperId, questions, elapsed, navigate, submitAttempt, attemptId, exam, settings]);

  // Auto-submit when a timed paper runs out.
  useEffect(() => {
    if (remaining !== null && remaining <= 0 && !submitting) void handleSubmit();
  }, [remaining, submitting, handleSubmit]);

  // Persist elapsed time when the student leaves mid-attempt.
  useEffect(() => {
    if (isGuest || !attemptId) return;
    const onHide = () => pauseAttempt.mutate({ attemptId, state: "paused", timeSpent: elapsed });
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [isGuest, attemptId, elapsed, pauseAttempt]);

  const loading = isGuest ? guestLoading : bundleLoading;

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 animate-pulse space-y-4"><div className="h-6 w-1/3 bg-slate-200 rounded" /><div className="h-64 bg-slate-200 rounded" /></div>;
  }

  if (!questions.length) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Helmet><title>Practice unavailable | ExamBriefs</title><meta name="robots" content="noindex, nofollow" /></Helmet>
        <h1 className="text-2xl font-bold text-slate-900">No questions to practise here yet</h1>
        <Link to={`/exambriefs/${examSlug}`} className="text-emerald-700 underline mt-3 inline-block">Back to the exam hub</Link>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => answers[q.id]?.selected).length;
  const isBookmarked = current ? bookmarked?.has(current.id) ?? false : false;

  return (
    <>
      <Helmet>
        <title>{`Practice · ${exam?.exam_name || "ExamBriefs"}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Status bar */}
        <div className="sticky top-0 z-20 -mx-4 mb-6 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
          <div className="min-w-0 text-xs sm:text-sm text-slate-600">
            <span className="whitespace-nowrap">
              Q <span className="font-semibold text-slate-900">{index + 1}</span>/{questions.length}
            </span>
            <span className="mx-2 text-slate-300">|</span>
            <span className="whitespace-nowrap">{answeredCount} answered</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-xs sm:text-sm font-medium text-slate-700 whitespace-nowrap">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {remaining !== null ? formatDuration(Math.max(0, remaining)) + " left" : formatDuration(elapsed)}
            </span>
            <button
              onClick={() => setConfirmSubmit(true)}
              className="min-h-[40px] rounded-md bg-emerald-600 px-3 sm:px-4 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Submit
            </button>
          </div>
        </div>


        <div className="grid gap-6 lg:grid-cols-[1fr_240px]">
          <div>
            {current && (
              <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                <div className="mb-3 flex items-start justify-between gap-4">
                  <div className="text-xs uppercase tracking-wide text-slate-500">
                    {current.subject || "General"}
                    {current.topic ? ` · ${current.topic}` : ""}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={toggleMark}
                      aria-pressed={answers[current.id]?.marked ?? false}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
                        answers[current.id]?.marked ? "border-amber-400 bg-amber-50 text-amber-700" : "border-slate-300 text-slate-600"
                      }`}
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" /> Review
                    </button>
                    {user && (
                      <button
                        onClick={() => toggleBookmark.mutate({ questionId: current.id, examId: exam?.id ?? null, bookmarked: isBookmarked })}
                        aria-pressed={isBookmarked}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
                          isBookmarked ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-300 text-slate-600"
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> Save
                      </button>
                    )}
                  </div>
                </div>

                <p className="whitespace-pre-line text-base leading-relaxed text-slate-900">{current.question_text}</p>

                <div className="mt-5 space-y-2">
                  {OPTION_KEYS.map((key) => {
                    const text = current[`option_${key}` as const];
                    if (!text) return null;
                    const active = answers[current.id]?.selected === key;
                    return (
                      <button
                        key={key}
                        onClick={() => select(key)}
                        className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition ${
                          active ? "border-emerald-600 bg-emerald-50" : "border-slate-200 hover:border-emerald-300"
                        }`}
                      >
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold uppercase ${
                          active ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-slate-600"
                        }`}>{key}</span>
                        <span className="text-slate-800">{text}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 flex items-center justify-between gap-3">
                  <button
                    onClick={() => goTo(index - 1)}
                    disabled={index === 0}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-md border border-slate-300 px-3 text-sm text-slate-700 disabled:opacity-40 sm:flex-none"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
                  </button>
                  <button
                    onClick={() => (index === questions.length - 1 ? setConfirmSubmit(true) : goTo(index + 1))}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-md bg-slate-900 px-3 text-sm text-white sm:flex-none"
                  >
                    {index === questions.length - 1 ? "Finish" : "Next"} <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            )}
          </div>

          {/* Palette */}
          <aside className="rounded-xl border border-slate-200 bg-white p-4">
            <button
              type="button"
              onClick={() => setPaletteOpen((v) => !v)}
              aria-expanded={paletteOpen}
              className="flex w-full items-center justify-between text-sm font-semibold text-slate-900 lg:cursor-default lg:pointer-events-none"
            >
              Question palette
              <ChevronRight
                className={`h-4 w-4 text-slate-500 transition-transform lg:hidden ${paletteOpen ? "rotate-90" : ""}`}
                aria-hidden="true"
              />
            </button>
            <div className={`${paletteOpen ? "block" : "hidden"} lg:block`}>
            <div className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-5">
              {questions.map((q, i) => {
                const a = answers[q.id];
                const cls = a?.marked
                  ? "bg-amber-100 border-amber-400 text-amber-800"
                  : a?.selected
                  ? "bg-emerald-100 border-emerald-400 text-emerald-800"
                  : "bg-white border-slate-300 text-slate-600";
                return (
                  <button
                    key={q.id}
                    onClick={() => goTo(i)}
                    aria-label={`Go to question ${i + 1}`}
                    className={`h-10 rounded border text-xs font-medium lg:h-8 ${cls} ${i === index ? "ring-2 ring-slate-900" : ""}`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            <dl className="mt-4 space-y-1 text-xs text-slate-600">
              <div className="flex justify-between"><dt>Answered</dt><dd>{answeredCount}</dd></div>
              <div className="flex justify-between"><dt>Marked</dt><dd>{questions.filter((q) => answers[q.id]?.marked).length}</dd></div>
              <div className="flex justify-between"><dt>Not visited</dt><dd>{questions.length - Object.keys(answers).length}</dd></div>
            </dl>
            {!user && (
              <p className="mt-4 text-xs text-slate-500">
                Practising as a guest — your score is shown at the end but not saved.
              </p>
            )}
            </div>
          </aside>

        </div>
      </div>

      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">Submit this attempt?</h2>
            <p className="mt-2 text-sm text-slate-600">
              You have answered {answeredCount} of {questions.length} questions. You will see solutions and topic-wise analysis next.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button onClick={() => setConfirmSubmit(false)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">
                Keep practising
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="rounded-md bg-emerald-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
