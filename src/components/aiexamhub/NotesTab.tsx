import { Button } from "@/components/ui/button";
import { Bot, BookOpen, Clock } from "lucide-react";
import { Chapter } from "@/hooks/use-ai-exam-hub";
import MathMarkdown from "./MathMarkdown";

interface Props {
  chapter?: Chapter;
  examName: string;
  onAskAI: () => void;
}

export function NotesTab({ chapter, examName, onAskAI }: Props) {
  if (!chapter) {
    return (
      <div className="grid place-items-center rounded-2xl border border-dashed border-aihub-line bg-aihub-surface p-12 text-center">
        <BookOpen className="mb-3 h-8 w-8 text-aihub-brand" />
        <p className="font-semibold text-aihub-ink">Pick a chapter to start revising</p>
        <p className="mt-1 text-sm text-aihub-muted">
          Formula sheets and notes for {examName} open right here.
        </p>
      </div>
    );
  }

  const words = chapter.notes_markdown?.split(/\s+/).length ?? 0;
  const minutes = Math.max(1, Math.round(words / 200));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
      <article className="rounded-2xl border border-aihub-line bg-aihub-surface p-5 shadow-sm sm:p-8">
        <nav className="mb-3 text-xs text-aihub-muted" aria-label="Breadcrumb">
          {examName} <span className="mx-1">/</span> {chapter.subject}
        </nav>

        <h1 className="text-2xl font-bold text-aihub-ink sm:text-3xl">
          {chapter.title} — Formula Sheet & Notes
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-aihub-brand-soft px-2.5 py-1 font-medium text-aihub-brand-strong">
            {chapter.subject}
          </span>
          {words > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-aihub-line px-2.5 py-1 text-aihub-muted">
              <Clock className="h-3 w-3" /> {minutes} min read
            </span>
          )}
        </div>

        {chapter.summary && <p className="mt-4 text-sm text-aihub-muted">{chapter.summary}</p>}

        <div className="mt-6 border-t border-aihub-line pt-6">
          {chapter.notes_markdown ? (
            <MathMarkdown>{chapter.notes_markdown}</MathMarkdown>
          ) : (
            <p className="text-aihub-muted">Notes for this chapter are being prepared.</p>
          )}
        </div>
      </article>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl bg-gradient-aihub p-5 text-white shadow-aihub">
          <Bot className="mb-2 h-6 w-6 text-aihub-accent" aria-hidden />
          <p className="text-sm font-semibold">Stuck on this chapter?</p>
          <p className="mt-1 text-xs text-white/75">
            The AI Tutor explains {chapter.title} step by step and gives you practice problems.
          </p>
          <Button
            onClick={onAskAI}
            className="mt-4 w-full bg-white text-aihub-brand-strong hover:bg-white/90"
          >
            Ask AI about this topic
          </Button>
        </div>
      </aside>
    </div>
  );
}

export default NotesTab;
