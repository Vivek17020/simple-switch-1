import { Link } from "react-router-dom";
import { Sparkles, ArrowRight } from "lucide-react";

/**
 * Cross-section link from ExamBriefs (government exams) to the AI Exam Hub
 * (JEE / NEET / MHT CET formula sheets, previous year questions and AI tutor).
 */
export function AIExamHubStrip({ className = "" }: { className?: string }) {
  return (
    <Link
      to="/ai-exam-hub"
      className={`group flex flex-wrap items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 transition-colors hover:bg-indigo-100 ${className}`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-600 text-white">
        <Sparkles className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 text-sm text-indigo-950">
        <span className="block font-semibold">Preparing for JEE, NEET or MHT CET?</span>
        <span className="block text-indigo-800/80">
          Free formula sheets, solved previous year questions and an AI tutor in the AI Exam Hub.
        </span>
      </span>
      <span className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700">
        Open AI Exam Hub
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </Link>
  );
}

export default AIExamHubStrip;
