import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock, ListChecks, PlayCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useExam } from "@/hooks/use-exams";
import { useExamSettings } from "@/hooks/use-exam-practice";

export default function ExamMockPage() {
  const { examSlug } = useParams();
  const { data: exam } = useExam(examSlug);
  const { data: settings } = useExamSettings(exam?.id);

  /** Only published mocks with approved questions are listed — the same engine, run against the clock. */
  const { data: mocks = [], isLoading } = useQuery({
    queryKey: ["exam-mocks", exam?.id, exam?.slug],
    enabled: !!exam,
    queryFn: async () => {
      const { data: legacy } = await supabase
        .from("exam_list")
        .select("id")
        .or(`slug.eq.${exam!.slug},exam_name.eq.${exam!.exam_name}`);
      const ids = (legacy || []).map((l) => l.id);
      if (!ids.length) return [];

      const { data: papers } = await supabase
        .from("exam_papers")
        .select("id, exam_title, year, tier, duration_minutes, negative_marking, marks_per_question")
        .in("exam_id", ids)
        .eq("paper_type", "mock")
        .eq("status", "published")
        .order("year", { ascending: false });
      const paperIds = (papers || []).map((p) => p.id);
      if (!paperIds.length) return [];

      const { data: questions } = await supabase
        .from("exam_questions")
        .select("paper_id")
        .in("paper_id", paperIds)
        .eq("status", "approved");
      const counts: Record<string, number> = {};
      for (const q of questions || []) {
        const id = q.paper_id as string;
        counts[id] = (counts[id] || 0) + 1;
      }
      return (papers || [])
        .map((p) => ({ ...p, questionCount: counts[p.id] || 0 }))
        .filter((p) => p.questionCount > 0);
    },
    staleTime: 5 * 60 * 1000,
  });


  return (
    <>
      <Helmet>
        <title>{`${exam?.exam_name || "Exam"} Mock Tests | ExamBriefs`.slice(0, 65)}</title>
        <meta
          name="description"
          content={`Timed ${exam?.exam_name || "government exam"} mock tests built from reviewed previous year questions, with instant scoring and solutions.`.slice(0, 158)}
        />
        {/* Not indexed until a meaningful number of mocks exist */}
        <meta name="robots" content="noindex, follow" />
        <link rel="canonical" href={`https://www.thebulletinbriefs.in/exambriefs/${examSlug}/mock`} />
      </Helmet>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <nav className="mb-4 text-sm text-slate-500">
          <Link to="/exambriefs" className="hover:text-emerald-700">ExamBriefs</Link>
          {exam && (
            <>
              <span className="mx-2">/</span>
              <Link to={`/exambriefs/${exam.slug}`} className="hover:text-emerald-700">{exam.exam_name}</Link>
            </>
          )}
          <span className="mx-2">/</span>
          <span className="text-slate-800">Mock tests</span>
        </nav>

        <h1 className="text-3xl font-bold text-slate-900">
          {exam?.exam_name ? `${exam.exam_name} Mock Tests` : "Mock Tests"}
        </h1>
        <p className="mt-2 text-slate-600">
          Full-length timed tests assembled from reviewed previous year questions. Scoring follows the real pattern
          {settings?.negative_marking ? `, including a ${settings.negative_marking} mark penalty per wrong answer` : ""}.
        </p>

        <div className="mt-8">
          {isLoading ? (
            <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-200" />)}</div>
          ) : mocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center">
              <ListChecks className="mx-auto mb-3 h-10 w-10 text-slate-400" aria-hidden="true" />
              <p className="font-medium text-slate-900">Mock tests are coming soon</p>
              <p className="mt-1 text-sm text-slate-600">
                Questions are reviewed before they go live, so mocks appear here as soon as a paper clears review.
              </p>
              {exam && (
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <Link
                    to={`/exambriefs/${exam.slug}/papers`}
                    className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    Previous year papers
                  </Link>
                  <Link
                    to={`/exambriefs/${exam.slug}`}
                    className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:border-emerald-500"
                  >
                    Back to exam hub
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {mocks.map((m) => (
                <li key={m.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-slate-900">{m.exam_title || `${exam?.exam_name} ${m.year}`}</p>
                    <p className="text-xs text-slate-500">
                      {m.year}
                      {m.tier ? ` · ${m.tier}` : ""} · {m.questionCount} questions
                      {m.duration_minutes ?? settings?.default_duration_minutes
                        ? ` · ${m.duration_minutes ?? settings?.default_duration_minutes} min`
                        : ""}
                      {typeof m.negative_marking === "number" ? ` · −${m.negative_marking} per wrong` : ""}
                    </p>
                  </div>
                  <Link
                    to={`/exambriefs/${exam!.slug}/papers/${m.id}`}
                    className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    <PlayCircle className="h-4 w-4" aria-hidden="true" /> Start mock
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {mocks.length > 0 && (
          <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Attempts pause automatically if you leave and can be
            resumed later when you are signed in.
          </p>
        )}
      </div>
    </>
  );
}
