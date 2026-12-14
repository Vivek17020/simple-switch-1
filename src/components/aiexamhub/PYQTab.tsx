import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Bookmark, BookmarkCheck, Check, X, FileText, Lightbulb } from "lucide-react";
import { PyqQuestion, useBookmarks } from "@/hooks/use-ai-exam-hub";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import MathMarkdown from "./MathMarkdown";
import { SkeletonCards } from "./AIExamHubSkeletons";

interface Props {
  questions: PyqQuestion[];
  chapterTitle?: string;
  examName: string;
  isLoading?: boolean;
}

const DIFFICULTY_STYLES: Record<string, string> = {
  Easy: "bg-aihub-accent/15 text-aihub-brand-strong",
  Medium: "bg-aihub-brand-soft text-aihub-brand-strong",
  Hard: "bg-destructive/10 text-destructive",
};

function QuestionCard({ q, index }: { q: PyqQuestion; index: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const { user } = useAuth();
  const { data: bookmarks, toggle } = useBookmarks();
  const isBookmarked = !!bookmarks?.some((b: { question_id: string }) => b.question_id === q.id);
  const answered = selected !== null;
  const isCorrect = selected === q.correct_option;

  const handleBookmark = () => {
    if (!user) {
      toast({ title: "Sign in required", description: "Sign in to save questions for revision." });
      return;
    }
    toggle.mutate({ questionId: q.id, bookmarked: isBookmarked });
  };

  return (
    <li className="relative rounded-2xl border border-aihub-line bg-aihub-surface p-5 shadow-sm transition-shadow hover:shadow-aihub sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2 pr-10">
        <span className="grid h-7 min-w-7 place-items-center rounded-lg bg-aihub-brand-soft px-2 text-xs font-bold text-aihub-brand-strong">
          Q{index + 1}
        </span>
        {q.exam_year && (
          <span className="rounded-full border border-aihub-line px-2.5 py-1 text-xs font-medium text-aihub-muted">
            {q.exam_year}
          </span>
        )}
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-semibold",
            DIFFICULTY_STYLES[q.difficulty] ?? DIFFICULTY_STYLES.Medium,
          )}
        >
          {q.difficulty}
        </span>
      </div>

      <button
        onClick={handleBookmark}
        className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-aihub-muted transition-colors hover:bg-aihub-brand-soft hover:text-aihub-brand-strong"
        aria-label={isBookmarked ? "Remove bookmark" : "Bookmark question"}
      >
        {isBookmarked ? (
          <BookmarkCheck className="h-4 w-4 text-aihub-brand" />
        ) : (
          <Bookmark className="h-4 w-4" />
        )}
      </button>

      <div className="text-aihub-ink">
        <MathMarkdown className="prose-p:my-1">{q.question_latex}</MathMarkdown>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {Object.entries(q.options_json).map(([key, value]) => {
          const isThis = selected === key;
          const isAnswer = key === q.correct_option;
          return (
            <button
              key={key}
              disabled={answered}
              onClick={() => setSelected(key)}
              className={cn(
                "flex min-h-[52px] items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-all",
                !answered &&
                  "border-aihub-line bg-aihub-bg hover:-translate-y-0.5 hover:border-aihub-brand hover:bg-aihub-brand-soft",
                answered && isThis && isCorrect && "border-aihub-accent bg-aihub-accent/10",
                answered && isThis && !isCorrect && "border-destructive bg-destructive/10",
                answered && !isThis && isAnswer && "border-aihub-accent bg-aihub-accent/5",
                answered && !isThis && !isAnswer && "border-aihub-line opacity-55",
              )}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-current text-xs font-bold">
                {key}
              </span>
              <span className="flex-1 text-aihub-ink">
                <MathMarkdown className="prose-p:my-0">{value}</MathMarkdown>
              </span>
              {answered && isThis && (
                isCorrect ? (
                  <Check className="h-4 w-4 shrink-0 text-aihub-accent" />
                ) : (
                  <X className="h-4 w-4 shrink-0 text-destructive" />
                )
              )}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="mt-4 rounded-xl border border-aihub-line bg-aihub-bg p-4">
          <p
            className={cn(
              "mb-2 flex items-center gap-2 text-sm font-semibold",
              isCorrect ? "text-aihub-brand-strong" : "text-destructive",
            )}
          >
            {isCorrect ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
            {isCorrect ? "Correct!" : `Incorrect — the answer is ${q.correct_option}.`}
          </p>
          {q.solution_latex && (
            <div className="mt-3 border-t border-aihub-line pt-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-aihub-muted">
                <Lightbulb className="h-3.5 w-3.5 text-aihub-accent" /> Step-by-step solution
              </p>
              <div className="text-aihub-ink">
                <MathMarkdown>{q.solution_latex}</MathMarkdown>
              </div>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="mt-2 text-aihub-brand-strong hover:bg-aihub-brand-soft"
            onClick={() => setSelected(null)}
          >
            Try again
          </Button>
        </div>
      )}
    </li>
  );
}

export function PYQTab({ questions, chapterTitle, examName, isLoading }: Props) {
  if (isLoading) {
    return <SkeletonCards count={3} />;
  }

  if (!questions.length) {
    return (
      <div className="grid place-items-center rounded-2xl border border-dashed border-aihub-line bg-aihub-surface p-12 text-center">
        <FileText className="mb-3 h-8 w-8 text-aihub-brand" />
        <p className="font-semibold text-aihub-ink">No past-year questions here yet</p>
        <p className="mt-1 text-sm text-aihub-muted">
          Pick another chapter from the list to start practising.
        </p>
      </div>
    );
  }

  return (
    <section>
      <h1 className="mb-1 text-2xl font-bold text-aihub-ink sm:text-3xl">
        {chapterTitle ? `${chapterTitle} — ` : ""}
        {examName} Previous Year Questions
      </h1>
      <p className="mb-5 text-sm text-aihub-muted">
        Solve interactively — tap an option for instant feedback and a worked solution.
      </p>
      <ul className="space-y-4">
        {questions.map((q, i) => (
          <QuestionCard key={q.id} q={q} index={i} />
        ))}
      </ul>
    </section>
  );
}

export default PYQTab;
