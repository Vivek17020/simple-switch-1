import { Helmet } from "react-helmet-async";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { Download, FileText, PlayCircle, ListChecks, AlertCircle } from "lucide-react";
import { useExam } from "@/hooks/use-exams";
import { useAuth } from "@/hooks/use-auth";
import {
  usePaper,
  usePaperQuestions,
  useResumableAttempt,
  usePastAttempts,
  useStartAttempt,
} from "@/hooks/use-exam-practice";
import { PRACTICE_MODE_LABELS, PracticeMode } from "@/lib/exam-scoring";
import { PracticeModes } from "@/components/exambriefs/practice-modes";

import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { toast } from "@/hooks/use-toast";

const BASE = "https://www.thebulletinbriefs.in";

export default function ExamPaperDetailPage() {
  const { examSlug, paperId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: exam } = useExam(examSlug);
  const { data: paper, isLoading } = usePaper(paperId);
  const { data: questions = [] } = usePaperQuestions(paperId);
  const { data: resumable } = useResumableAttempt(paperId);
  const { data: pastAttempts = [] } = usePastAttempts(paperId);
  const startAttempt = useStartAttempt();

  const [mode, setMode] = useState<PracticeMode>("full_paper");
  const [subject, setSubject] = useState<string>("");

  const subjects = useMemo(() => {
    const set = new Set<string>();
    questions.forEach((q) => q.subject && set.add(q.subject));
    return Array.from(set).sort();
  }, [questions]);

  const topics = useMemo(() => {
    const map = new Map<string, number>();
    questions.forEach((q) => {
      const t = q.topic || "General";
      map.set(t, (map.get(t) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [questions]);

  const difficulties = useMemo(() => {
    const map = new Map<string, number>();
    questions.forEach((q) => {
      const d = (q.difficulty || "unrated").toLowerCase();
      map.set(d, (map.get(d) || 0) + 1);
    });
    return Array.from(map.entries());
  }, [questions]);

  const selected = useMemo(
    () => (mode === "section" && subject ? questions.filter((q) => q.subject === subject) : questions),
    [mode, subject, questions]
  );

  const handleStart = async () => {
    if (!selected.length) return;
    if (!user) {
      navigate(
        `/exambriefs/${examSlug}/practice/guest?paperId=${paperId}&mode=${mode}${
          subject ? `&subject=${encodeURIComponent(subject)}` : ""
        }`
      );
      return;
    }
    try {
      const id = await startAttempt.mutateAsync({
        paperId: paperId!,
        examId: exam?.id ?? null,
        mode,
        filters: subject ? { subject } : {},
        questionIds: selected.map((q) => q.id),
      });
      navigate(`/exambriefs/${examSlug}/practice/${id}`);
    } catch {
      toast({ title: "Could not start the attempt", description: "Please try again.", variant: "destructive" });
    }
  };

  if (isLoading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 animate-pulse space-y-4"><div className="h-8 bg-slate-200 rounded w-2/3" /><div className="h-40 bg-slate-200 rounded" /></div>;
  }

  if (!paper || !exam) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Helmet><title>Paper not found | ExamBriefs</title><meta name="robots" content="noindex, follow" /></Helmet>
        <h1 className="text-2xl font-bold text-slate-900">Paper not found</h1>
        <Link to={`/exambriefs`} className="text-emerald-700 underline mt-3 inline-block">Back to ExamBriefs</Link>
      </div>
    );
  }

  const title = paper.exam_title || `${exam.exam_name} ${paper.year} Question Paper`;
  const url = `${BASE}/exambriefs/${exam.slug}/papers/${paper.id}`;

  return (
    <>
      <Helmet>
        <title>{`${title} PDF & Online Test`.slice(0, 62)}</title>
        <meta
          name="description"
          content={`Download the ${title} PDF and attempt it online with instant scoring, solutions and topic-wise analysis.`.slice(0, 158)}
        />
        <link rel="canonical" href={url} />
      </Helmet>
      <BreadcrumbSchema
        items={[
          { name: "Home", url: BASE },
          { name: "ExamBriefs", url: `${BASE}/exambriefs` },
          { name: exam.exam_name, url: `${BASE}/exambriefs/${exam.slug}` },
          { name: "Papers", url: `${BASE}/exambriefs/${exam.slug}/papers` },
          { name: title, url },
        ]}
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <nav className="text-sm text-slate-500 mb-4">
          <Link to="/exambriefs" className="hover:text-emerald-700">ExamBriefs</Link>
          <span className="mx-2">/</span>
          <Link to={`/exambriefs/${exam.slug}`} className="hover:text-emerald-700">{exam.exam_name}</Link>
          <span className="mx-2">/</span>
          <Link to={`/exambriefs/${exam.slug}/papers`} className="hover:text-emerald-700">Papers</Link>
        </nav>

        <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
        <p className="text-slate-600 mt-2">
          {paper.year}
          {paper.tier ? ` · ${paper.tier}` : ""}
          {paper.questions_count ? ` · ${paper.questions_count} questions in the paper` : ""}
          {questions.length ? ` · ${questions.length} available for online practice` : ""}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          {paper.file_url && (
            <a
              href={paper.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Download PDF
            </a>
          )}
          <button
            onClick={handleStart}
            disabled={!selected.length || startAttempt.isPending}
            className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <PlayCircle className="h-4 w-4" aria-hidden="true" />
            {startAttempt.isPending ? "Starting…" : "Attempt Online"}
          </button>
          {resumable && (
            <Link
              to={`/exambriefs/${exam.slug}/practice/${resumable.id}`}
              className="inline-flex items-center gap-2 rounded-md border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
            >
              Resume your attempt
            </Link>
          )}
        </div>

        {!user && (
          <p className="mt-3 text-sm text-slate-500">
            You can practise without signing in.{" "}
            <Link to="/auth" className="text-emerald-700 underline">Sign in</Link> to save your attempt and track progress.
          </p>
        )}

        {questions.length === 0 && (
          <div className="mt-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>The questions for this paper are still under review. The PDF is available now; online practice opens once the questions are approved.</span>
          </div>
        )}

        {/* Attempt this paper */}
        {questions.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-emerald-600" aria-hidden="true" /> Attempt this paper
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(["full_paper", "section"] as PracticeMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  disabled={m === "section" && subjects.length === 0}
                  className={`rounded-lg border p-4 text-left text-sm transition ${
                    mode === m ? "border-emerald-600 bg-emerald-50" : "border-slate-200 bg-white hover:border-emerald-300"
                  } disabled:opacity-40 disabled:hover:border-slate-200`}
                >
                  <span className="font-medium text-slate-900">{PRACTICE_MODE_LABELS[m]}</span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {m === "full_paper"
                      ? `All ${questions.length} approved questions`
                      : subjects.length
                      ? "One section of this paper at a time"
                      : "No sections tagged on this paper"}
                  </span>
                </button>
              ))}
            </div>

            {mode === "section" && subjects.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {subjects.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSubject(s)}
                    className={`rounded-full border px-3 py-1 text-xs ${
                      subject === s ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-slate-700"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">
              {selected.length} questions will be served in this attempt.
            </p>
          </section>
        )}

        {/* Topic, mistake and bookmark practice across this paper */}
        <PracticeModes exam={exam} paperIds={[paper.id]} hideFullPaper className="mt-10" />


        {/* Breakdown */}
        {questions.length > 0 && (
          <section className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">Topics covered</h2>
              <ul className="mt-3 space-y-1 text-sm text-slate-700">
                {topics.map(([t, c]) => (
                  <li key={t} className="flex justify-between"><span>{t}</span><span className="text-slate-500">{c}</span></li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">Difficulty mix</h2>
              <ul className="mt-3 space-y-1 text-sm text-slate-700">
                {difficulties.map(([d, c]) => (
                  <li key={d} className="flex justify-between capitalize"><span>{d}</span><span className="text-slate-500">{c}</span></li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {pastAttempts.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-semibold text-slate-900">Your past attempts</h2>
            <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {pastAttempts.map((a) => (
                <li key={a.id} className="flex items-center justify-between p-4 text-sm">
                  <span className="text-slate-700">
                    {a.correct_answers}/{a.total_questions} correct
                    {a.completed_at ? ` · ${new Date(a.completed_at).toLocaleDateString()}` : ""}
                  </span>
                  <Link to={`/exambriefs/${exam.slug}/result/${a.id}`} className="text-emerald-700 underline">
                    View result
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-10 flex flex-wrap gap-4 text-sm">
          <Link to={`/exambriefs/${exam.slug}/papers`} className="text-emerald-700 underline">
            <FileText className="mr-1 inline h-4 w-4" aria-hidden="true" /> All {exam.exam_name} papers
          </Link>
          <Link to={`/exambriefs/${exam.slug}`} className="text-emerald-700 underline">Back to {exam.exam_name} hub</Link>
        </div>
      </div>
    </>
  );
}
