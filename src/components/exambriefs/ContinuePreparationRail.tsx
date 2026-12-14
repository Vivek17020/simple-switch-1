import { Link } from "react-router-dom";
import { ArrowRight, FileText, ListChecks, Newspaper, Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import {
  useArticleRailExam,
  useArticleExamCategory,
  useExamLatestUpdate,
  useExamRailProgress,
} from "@/hooks/use-article-exam-rail";

interface Props {
  articleId: string;
  tags?: string[];
}

function Row({
  label,
  title,
  cta,
  to,
  icon: Icon,
}: {
  label: string;
  title: string;
  cta: string;
  to: string;
  icon: typeof FileText;
}) {
  return (
    <li className="px-3 py-2.5">
      <Link to={to} className="block group">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
          <Icon className="h-3 w-3" aria-hidden="true" />
          {label}
        </p>
        <p className="text-sm font-semibold mt-0.5 line-clamp-2 group-hover:text-primary">
          {title}
        </p>
        <span className="text-xs font-medium text-primary inline-flex items-center gap-1 mt-1">
          {cta} <ArrowRight className="h-3 w-3" />
        </span>
      </Link>
    </li>
  );
}

/**
 * Right-rail preparation card. Renders only when the article maps to an
 * active exam; otherwise nothing is shown so the rail collapses cleanly.
 */
export function ContinuePreparationRail({ articleId, tags = [] }: Props) {
  const { user } = useAuth();
  const { data: exam, isLoading } = useArticleRailExam(articleId, tags);
  const { data: latest } = useExamLatestUpdate(exam?.id, articleId);
  const { data: progress } = useExamRailProgress(exam?.id);
  const { data: category } = useArticleExamCategory(articleId, tags, !isLoading && !exam);

  if (isLoading) {
    return (
      <Card className="shadow-sm">
        <CardHeader className="pb-2">
          <Skeleton className="h-4 w-40" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!exam) {
    if (!category) return null;
    return (
      <Card className="shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" aria-hidden="true" />
            Explore {category.name} Exam Hubs
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y border-t">
            <Row
              label="ExamBriefs"
              title={`${category.name} exams — syllabus, papers & updates`}
              cta={`Open ${category.name} hubs`}
              to={`/exambriefs/category/${category.slug}`}
              icon={Target}
            />
          </ul>
        </CardContent>
      </Card>
    );
  }

  const name = exam.exam_name;

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" aria-hidden="true" />
          Continue {name} Preparation
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y border-t">
          <Row
            label="Exam Hub"
            title={`${name} — syllabus, eligibility & updates`}
            cta={`Open ${name} hub`}
            to={`/exambriefs/${exam.slug}`}
            icon={Target}
          />
          {latest && (
            <Row
              label="Latest Update"
              title={latest.title}
              cta="Read"
              to={`/article/${latest.slug}`}
              icon={Newspaper}
            />
          )}
          <Row
            label="Practice Now"
            title={`${name} Previous Year Papers`}
            cta="Start Practice"
            to={`/exambriefs/${exam.slug}/papers`}
            icon={FileText}
          />

          <Row
            label="Mock Tests"
            title={`${name} Mock Test`}
            cta="Take Mock"
            to={`/exambriefs/${exam.slug}/mock`}
            icon={ListChecks}
          />
        </ul>

        {user && progress ? (
          <div className="border-t px-3 py-3 bg-primary/5">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Your Progress
            </p>
            <dl className="mt-1.5 space-y-1 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Questions attempted</dt>
                <dd className="font-semibold">{progress.questionsAttempted}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Accuracy</dt>
                <dd className="font-semibold">{progress.accuracy}%</dd>
              </div>
              {progress.weakestTopic && (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Weak topic</dt>
                  <dd className="font-semibold truncate">{progress.weakestTopic}</dd>
                </div>
              )}
            </dl>
            <Link
              to={`/exambriefs/${exam.slug}/papers`}
              className="mt-2 text-xs font-semibold text-primary inline-flex items-center gap-1 hover:underline"
            >
              Continue Practice <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        ) : (
          <div className="border-t px-3 py-3 bg-primary/5">
            <p className="text-sm font-semibold">Start preparing for {name}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Practice previous-year questions, take mock tests and track your preparation.
            </p>
            <Link
              to={`/exambriefs/${exam.slug}`}
              className="mt-2 text-xs font-semibold text-primary inline-flex items-center gap-1 hover:underline"
            >
              Explore {name} <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default ContinuePreparationRail;
