import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, FileText, PlayCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useExam } from "@/hooks/use-exams";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";

const BASE = "https://www.thebulletinbriefs.in";

export default function ExamPapersPage() {
  const { examSlug } = useParams();
  const { user } = useAuth();
  const { data: exam } = useExam(examSlug);

  const { data: papers = [], isLoading } = useQuery({
    queryKey: ["exam-papers-by-name", exam?.exam_name],
    enabled: !!exam,
    queryFn: async () => {
      // Read-only lookup against the existing exam_list / exam_papers tables.
      const { data: legacy } = await supabase
        .from("exam_list")
        .select("id")
        .or(`slug.eq.${exam!.slug},exam_name.eq.${exam!.exam_name}`);

      const ids = (legacy || []).map((l) => l.id);
      if (ids.length === 0) return [];

      const { data, error } = await supabase
        .from("exam_papers")
        .select("id, exam_title, year, tier, file_url, questions_count, download_count, parsing_status")
        .in("exam_id", ids)
        .order("year", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const paperIds = papers.map((p) => p.id);

  /** Approved question counts drive whether a paper is attemptable online. */
  const { data: approved = {} } = useQuery({
    queryKey: ["exam-papers-approved-counts", paperIds.join(",")],
    enabled: paperIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_questions")
        .select("paper_id")
        .in("paper_id", paperIds)
        .eq("status", "approved");
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data || []) {
        const id = row.paper_id as string;
        counts[id] = (counts[id] || 0) + 1;
      }
      return counts;
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: attempted = new Set<string>() } = useQuery({
    queryKey: ["exam-papers-attempted", user?.id, paperIds.join(",")],
    enabled: !!user && paperIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("exam_attempts")
        .select("paper_id")
        .eq("user_id", user!.id)
        .eq("is_completed", true)
        .in("paper_id", paperIds);
      return new Set((data || []).map((a) => a.paper_id as string));
    },
    staleTime: 60 * 1000,
  });

  if (!exam) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Helmet>
          <title>Exam papers not found | ExamBriefs</title>
          <meta name="robots" content="noindex, follow" />
        </Helmet>
        <h1 className="text-2xl font-bold text-slate-900">Exam not found</h1>
        <p className="text-slate-600 mt-2">
          Browse all <Link to="/exambriefs" className="text-emerald-700 underline">exam hubs</Link>.
        </p>
      </div>
    );
  }

  const url = `${BASE}/exambriefs/${exam.slug}/papers`;

  return (
    <>
      <Helmet>
        <title>{`${exam.exam_name} Previous Year Papers PDF | ExamBriefs`.slice(0, 65)}</title>
        <meta
          name="description"
          content={`Download ${exam.exam_name} previous year question papers as PDF or attempt them online with instant scoring and solutions.`.slice(0, 158)}
        />
        <link rel="canonical" href={url} />
      </Helmet>
      <BreadcrumbSchema
        items={[
          { name: "Home", url: BASE },
          { name: "ExamBriefs", url: `${BASE}/exambriefs` },
          { name: exam.exam_name, url: `${BASE}/exambriefs/${exam.slug}` },
          { name: "Previous Year Papers", url },
        ]}
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <nav className="text-sm text-slate-500 mb-4">
          <Link to="/exambriefs" className="hover:text-emerald-700">ExamBriefs</Link>
          <span className="mx-2">/</span>
          <Link to={`/exambriefs/${exam.slug}`} className="hover:text-emerald-700">{exam.exam_name}</Link>
          <span className="mx-2">/</span>
          <span className="text-slate-800">Previous Year Papers</span>
        </nav>

        <h1 className="text-3xl font-bold text-slate-900">{exam.exam_name} Previous Year Papers</h1>
        <p className="text-slate-600 mt-2 max-w-2xl">
          Year-wise question papers for {exam.exam_name}. Download the PDF, or attempt the paper online and get instant
          scoring, solutions and topic-wise analysis.
        </p>

        <div className="mt-8">
          {isLoading ? (
            <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-16 rounded-lg bg-slate-200 animate-pulse" />)}</div>
          ) : papers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center">
              <FileText className="h-10 w-10 mx-auto mb-3 text-slate-400" aria-hidden="true" />
              <p className="font-medium text-slate-900">No previous papers yet for {exam.exam_name}</p>
              <p className="mt-1 text-sm text-slate-600">
                We are digitising papers exam by exam. Meanwhile, browse the full{" "}
                <a href="/previous-year-papers" className="text-emerald-700 underline">papers library</a> or head back to
                the <Link to={`/exambriefs/${exam.slug}`} className="text-emerald-700 underline">{exam.exam_name} hub</Link>.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {papers.map((p) => {
                const count = approved[p.id] || 0;
                return (
                  <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <Link
                        to={`/exambriefs/${exam.slug}/papers/${p.id}`}
                        className="font-medium text-slate-900 hover:text-emerald-700"
                      >
                        {p.exam_title || `${exam.exam_name} ${p.year}`}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {p.year}
                        {p.tier ? ` · ${p.tier}` : ""}
                        {p.questions_count ? ` · ${p.questions_count} questions` : ""}
                        {count ? ` · ${count} available online` : " · online practice coming soon"}
                      </p>
                      {attempted.has(p.id) && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> You have attempted this paper
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/exambriefs/${exam.slug}/papers/${p.id}`}
                        className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:border-emerald-400"
                      >
                        View paper
                      </Link>
                      {count > 0 && (
                        <Link
                          to={`/exambriefs/${exam.slug}/papers/${p.id}`}
                          className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                        >
                          <PlayCircle className="h-4 w-4" aria-hidden="true" /> Attempt online
                        </Link>
                      )}
                      {p.file_url && (
                        <a
                          href={p.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-md border border-emerald-600 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
                        >
                          <Download className="h-4 w-4" aria-hidden="true" /> PDF
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-10 flex flex-wrap gap-3 text-sm">
          <Link to={`/exambriefs/${exam.slug}`} className="text-emerald-700 underline">Back to {exam.exam_name} hub</Link>
          <Link to={`/exambriefs/${exam.slug}/mock`} className="text-emerald-700 underline">Mock tests</Link>
        </div>
      </div>
    </>
  );
}
