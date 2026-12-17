import { Link } from "react-router-dom";
import { ArrowRight, Target } from "lucide-react";

/**
 * Compact, mobile-only entry point to the ExamBriefs preparation section.
 * Placed high on the news homepage so students on phones discover it quickly.
 */
export function MobileExamPrepCta() {
  return (
    <Link
      to="/exambriefs"
      className="sm:hidden flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 my-6"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
        <Target className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-emerald-900">
          Preparing for a government exam?
        </span>
        <span className="block text-sm text-emerald-800/80">
          Syllabus, papers and mock tests — exam by exam on ExamBriefs.
        </span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
    </Link>
  );
}

export default MobileExamPrepCta;
