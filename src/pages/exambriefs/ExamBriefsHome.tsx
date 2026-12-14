import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Target, ArrowRight, FileText, ClipboardList } from "lucide-react";
import { useExams } from "@/hooks/use-exams";
import { EXAM_CATEGORIES, matchesCategory } from "./exam-categories";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { AIExamHubStrip } from "@/components/exambriefs/AIExamHubStrip";

const BASE = "https://www.thebulletinbriefs.in";

export default function ExamBriefsHome() {
  const { data: exams = [], isLoading } = useExams();

  const featured = exams.slice(0, 8);

  return (
    <>
      <Helmet>
        <title>ExamBriefs — Government Exam Preparation Hub | TheBulletinBriefs</title>
        <meta
          name="description"
          content="Exam hubs for SSC, Banking, Railway, Teaching, Defence, State PSC and Police recruitment — syllabus, eligibility, pattern, previous year papers and result updates in one place."
        />
        <link rel="canonical" href={`${BASE}/exambriefs`} />
      </Helmet>
      <BreadcrumbSchema
        items={[
          { name: "Home", url: BASE },
          { name: "ExamBriefs", url: `${BASE}/exambriefs` },
        ]}
      />

      <section className="bg-emerald-950 text-emerald-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="inline-flex items-center gap-2 text-emerald-300 text-sm font-medium mb-3">
            <Target className="h-4 w-4" aria-hidden="true" /> Preparation ecosystem
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold max-w-3xl">
            One hub for every government exam you are preparing for
          </h1>
          <p className="mt-4 text-emerald-100/80 max-w-2xl">
            Eligibility, syllabus, exam pattern, salary, cut offs, previous year papers and every notification,
            result and answer key we publish — organised exam by exam.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <AIExamHubStrip />
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">

        <h2 className="text-2xl font-bold text-slate-900 mb-6">Browse by category</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {EXAM_CATEGORIES.map((cat) => {
            const count = exams.filter((e) => matchesCategory(e.category, cat)).length;
            return (
              <Link
                key={cat.slug}
                to={`/exambriefs/category/${cat.slug}`}
                className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-emerald-500 hover:shadow-sm transition"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900 group-hover:text-emerald-700">{cat.name}</h3>
                  <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600" aria-hidden="true" />
                </div>
                <p className="text-sm text-slate-600 mt-1">{cat.tagline}</p>
                <p className="text-xs text-slate-500 mt-3">{count} exam{count === 1 ? "" : "s"}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <h2 className="text-2xl font-bold text-slate-900 mb-6">Featured exams</h2>
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 rounded-xl bg-slate-200 animate-pulse" />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-600">
            <ClipboardList className="h-10 w-10 mx-auto mb-3 text-slate-400" aria-hidden="true" />
            Exam hubs are being published. Meanwhile, browse{" "}
            <a href="/previous-year-papers" className="text-emerald-700 underline">previous year papers</a> and{" "}
            <a href="/admit-cards" className="text-emerald-700 underline">admit cards</a>.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featured.map((exam) => (
              <Link
                key={exam.id}
                to={`/exambriefs/${exam.slug}`}
                className="rounded-xl border border-slate-200 bg-white p-5 hover:border-emerald-500 hover:shadow-sm transition"
              >
                <h3 className="font-semibold text-slate-900">{exam.exam_name}</h3>
                {exam.organization && <p className="text-xs text-slate-500 mt-1">{exam.organization}</p>}
                {exam.short_description && (
                  <p className="text-sm text-slate-600 mt-2 line-clamp-3">{exam.short_description}</p>
                )}
                <span className="mt-3 inline-flex items-center gap-1 text-xs text-emerald-700">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" /> View exam hub
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
