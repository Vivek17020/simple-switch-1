import { Link } from "react-router-dom";
import { FileText, ListChecks, Target } from "lucide-react";
import { useArticleExams } from "@/hooks/use-exams";

interface Props {
  articleId?: string;
}

/**
 * Renders only when the article is linked to an exam via exam_article_links.
 * Articles with no link render nothing at all.
 */
export function ContinueYourPreparation({ articleId }: Props) {
  const { data: exams = [] } = useArticleExams(articleId);

  if (!articleId || exams.length === 0) return null;

  return (
    <section className="my-8 rounded-xl border border-emerald-200 bg-emerald-50/60 p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold text-emerald-900 mb-3">
        <Target className="h-5 w-5" aria-hidden="true" /> Continue your preparation
      </h2>
      <div className="space-y-4">
        {exams.map((exam) => (
          <div key={exam.id}>
            <Link to={`/exambriefs/${exam.slug}`} className="font-semibold text-emerald-800 hover:underline">
              {exam.exam_name} exam hub
            </Link>
            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              <Link
                to={`/exambriefs/${exam.slug}/papers`}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-200 px-3 py-1 hover:border-emerald-500"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Previous year papers
              </Link>
              <Link
                to={`/exambriefs/${exam.slug}/mock`}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-200 px-3 py-1 hover:border-emerald-500"
              >
                <ListChecks className="h-3.5 w-3.5" aria-hidden="true" /> Mock tests
              </Link>
              <Link
                to={`/exambriefs/${exam.slug}#syllabus`}
                className="rounded-full bg-white border border-emerald-200 px-3 py-1 hover:border-emerald-500"
              >
                Syllabus
              </Link>
              <Link
                to={`/exambriefs/${exam.slug}#salary`}
                className="rounded-full bg-white border border-emerald-200 px-3 py-1 hover:border-emerald-500"
              >
                Salary
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default ContinueYourPreparation;
