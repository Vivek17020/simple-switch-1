import { BookOpen, Bot, FileText, Sparkles, Upload, Zap } from "lucide-react";

interface Props {
  examName: string;
  description?: string | null;
  chapterCount: number;
  subjectCount: number;
  remaining: string;
  onTabChange: (tab: string) => void;
}

const ACTIONS = [
  { tab: "notes", icon: BookOpen, title: "Formula sheets & notes", copy: "Every formula, chapter by chapter." },
  { tab: "pyq", icon: FileText, title: "Past-year questions", copy: "Solve with instant feedback." },
  { tab: "tutor", icon: Bot, title: "AI Tutor", copy: "Step-by-step doubt solving." },
  { tab: "upload", icon: Upload, title: "My private PDFs", copy: "Ask AI from your own notes." },
];

export function AIExamHubHero({
  examName,
  description,
  chapterCount,
  subjectCount,
  remaining,
  onTabChange,
}: Props) {
  return (
    <section className="overflow-hidden rounded-2xl bg-gradient-aihub text-white shadow-aihub">
      <div className="relative p-6 sm:p-9">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-aihub-accent/20 blur-3xl"
        />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> AI-powered preparation workspace
          </span>

          <h1 className="mt-4 text-2xl font-bold leading-tight sm:text-4xl">
            {examName} PYQs, formula sheets and an AI tutor
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80 sm:text-base">
            {description ??
              `Everything you need for ${examName} in one place — revise chapter notes, practise previous-year questions and get your doubts solved step by step.`}
          </p>

          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
            {[
              { label: "Chapters", value: chapterCount },
              { label: "Subjects", value: subjectCount },
              { label: "Free AI solves left today", value: remaining },
            ].map((s) => (
              <div key={s.label}>
                <dt className="text-xs uppercase tracking-wide text-white/60">{s.label}</dt>
                <dd className="text-xl font-bold">{s.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ACTIONS.map((a) => (
              <button
                key={a.tab}
                type="button"
                onClick={() => onTabChange(a.tab)}
                className="group rounded-xl border border-white/15 bg-white/10 p-4 text-left backdrop-blur transition hover:border-white/40 hover:bg-white/20"
              >
                <a.icon className="mb-2 h-5 w-5 text-aihub-accent" aria-hidden />
                <p className="text-sm font-semibold">{a.title}</p>
                <p className="mt-0.5 text-xs text-white/70">{a.copy}</p>
              </button>
            ))}
          </div>

          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-white/70">
            <Zap className="h-3.5 w-3.5 text-aihub-accent" aria-hidden /> Free every day — no card needed.
          </p>
        </div>
      </div>
    </section>
  );
}

export default AIExamHubHero;
