import { Link } from "react-router-dom";
import { ArrowRight, Target } from "lucide-react";
import { EXAM_CATEGORIES } from "@/pages/exambriefs/exam-categories";

export function ExamBriefsStrip() {
  return (
    <section className="py-6 sm:py-8" aria-labelledby="exambriefs-strip-heading">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2
          id="exambriefs-strip-heading"
          className="text-xl sm:text-2xl font-bold flex items-center gap-2"
        >
          <Target className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" /> Explore ExamBriefs
        </h2>
        <Link
          to="/exambriefs"
          className="shrink-0 inline-flex min-h-[44px] items-center gap-1 text-sm text-emerald-700 hover:underline"
        >
          All exams <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <p className="text-muted-foreground mb-4 text-sm max-w-2xl">
        Syllabus, eligibility, exam pattern, previous year papers and result updates — organised exam by exam.
      </p>

      {/* Mobile: swipeable chip row */}
      <div className="sm:hidden -mx-4 px-4 overflow-x-auto scrollbar-hide">
        <div className="flex gap-2 w-max pb-1">
          {EXAM_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              to={`/exambriefs/category/${cat.slug}`}
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-4 text-sm font-medium text-emerald-800"
            >
              {cat.name}
            </Link>
          ))}
        </div>
      </div>

      {/* Tablet and up: card grid */}
      <div className="hidden sm:grid sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {EXAM_CATEGORIES.map((cat) => (
          <Link
            key={cat.slug}
            to={`/exambriefs/category/${cat.slug}`}
            className="rounded-lg border bg-card p-4 text-center hover:border-emerald-500 transition-colors"
          >
            <span className="font-medium text-sm">{cat.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default ExamBriefsStrip;
