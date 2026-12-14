import { Link } from "react-router-dom";
import { Target } from "lucide-react";
import { EXAM_CATEGORIES } from "@/pages/exambriefs/exam-categories";

export function ExamBriefsFooter() {
  return (
    <footer className="bg-emerald-950 text-emerald-100/80 border-t border-emerald-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2">
          <Link to="/exambriefs" className="flex items-center gap-2 mb-3 text-white font-bold text-lg">
            <Target className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            ExamBriefs
          </Link>
          <p className="text-sm max-w-md">
            A preparation ecosystem for Indian government exams — exam hubs, previous year papers, syllabus,
            eligibility and result updates, curated by the TheBulletinBriefs newsroom.
          </p>
        </div>

        <div>
          <h2 className="text-white font-semibold mb-3 text-sm uppercase tracking-wide">Exam Categories</h2>
          <ul className="space-y-2 text-sm">
            {EXAM_CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link to={`/exambriefs/category/${c.slug}`} className="hover:text-white">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-white font-semibold mb-3 text-sm uppercase tracking-wide">More from us</h2>
          <ul className="space-y-2 text-sm">
            <li><a href="/" className="hover:text-white">Latest News</a></li>
            <li><a href="/ai-exam-hub" className="hover:text-white">AI Exam Hub (JEE, NEET, CET)</a></li>
            <li><a href="/upscbriefs" className="hover:text-white">UPSCBriefs</a></li>
            <li><a href="/admit-cards" className="hover:text-white">Admit Cards</a></li>
            <li><a href="/previous-year-papers" className="hover:text-white">Previous Year Papers</a></li>
            <li><a href="/contact" className="hover:text-white">Contact</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-emerald-900 py-4 text-center text-xs">
        © {new Date().getFullYear()} TheBulletinBriefs · ExamBriefs
      </div>
    </footer>
  );
}
