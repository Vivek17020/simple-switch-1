import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { useExams } from "@/hooks/use-exams";
import { categoryBySlug, matchesCategory, EXAM_CATEGORIES } from "./exam-categories";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";

const BASE = "https://www.thebulletinbriefs.in";

export default function ExamCategoryPage() {
  const { slug } = useParams();
  const def = categoryBySlug(slug);
  const { data: exams = [], isLoading } = useExams();

  if (!def) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Helmet>
          <title>Exam category not found | ExamBriefs</title>
          <meta name="robots" content="noindex, follow" />
        </Helmet>
        <h1 className="text-2xl font-bold text-slate-900">Category not found</h1>
        <p className="text-slate-600 mt-2">
          Pick one of our{" "}
          <Link to="/exambriefs" className="text-emerald-700 underline">
            exam categories
          </Link>
          .
        </p>
      </div>
    );
  }

  const list = exams.filter((e) => matchesCategory(e.category, def));
  const url = `${BASE}/exambriefs/category/${def.slug}`;

  return (
    <>
      <Helmet>
        <title>{`${def.name} Exams — Syllabus, Papers & Updates | ExamBriefs`}</title>
        <meta name="description" content={`${def.name} exam hubs: ${def.tagline}. Syllabus, eligibility, exam pattern, previous year papers and the latest notifications.`} />
        <link rel="canonical" href={url} />
      </Helmet>
      <BreadcrumbSchema
        items={[
          { name: "Home", url: BASE },
          { name: "ExamBriefs", url: `${BASE}/exambriefs` },
          { name: def.name, url },
        ]}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <nav className="text-sm text-slate-500 mb-4">
          <Link to="/exambriefs" className="hover:text-emerald-700">ExamBriefs</Link>
          <span className="mx-2">/</span>
          <span className="text-slate-800">{def.name}</span>
        </nav>

        <h1 className="text-3xl font-bold text-slate-900">{def.name} Exams</h1>
        <p className="text-slate-600 mt-2 max-w-2xl">{def.tagline}</p>

        <div className="mt-8">
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[...Array(3)].map((_, i) => <div key={i} className="h-28 rounded-xl bg-slate-200 animate-pulse" />)}
            </div>
          ) : list.length === 0 ? (
            <p className="text-slate-600">
              No {def.name} exam hubs published yet. Explore other{" "}
              <Link to="/exambriefs" className="text-emerald-700 underline">exam categories</Link>.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((exam) => (
                <Link
                  key={exam.id}
                  to={`/exambriefs/${exam.slug}`}
                  className="rounded-xl border border-slate-200 bg-white p-5 hover:border-emerald-500 hover:shadow-sm transition"
                >
                  <h2 className="font-semibold text-slate-900">{exam.exam_name}</h2>
                  {exam.organization && <p className="text-xs text-slate-500 mt-1">{exam.organization}</p>}
                  {exam.short_description && (
                    <p className="text-sm text-slate-600 mt-2 line-clamp-3">{exam.short_description}</p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="mt-12 border-t border-slate-200 pt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">Other categories</h2>
          <div className="flex flex-wrap gap-2">
            {EXAM_CATEGORIES.filter((c) => c.slug !== def.slug).map((c) => (
              <Link
                key={c.slug}
                to={`/exambriefs/category/${c.slug}`}
                className="px-3 py-1.5 rounded-full text-sm bg-white border border-slate-200 hover:border-emerald-500"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
