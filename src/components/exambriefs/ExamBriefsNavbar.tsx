import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X, Target, ExternalLink } from "lucide-react";
import { EXAM_CATEGORIES } from "@/pages/exambriefs/exam-categories";

export function ExamBriefsNavbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-emerald-950 text-emerald-50 border-b border-emerald-800">
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" aria-label="ExamBriefs">
        <div className="flex h-16 items-center justify-between">
          <Link to="/exambriefs" className="flex items-center gap-2 font-bold text-lg">
            <Target className="h-6 w-6 text-emerald-400" aria-hidden="true" />
            <span>
              Exam<span className="text-emerald-400">Briefs</span>
            </span>
          </Link>

          <div className="hidden lg:flex items-center gap-1">
            {EXAM_CATEGORIES.map((cat) => (
              <NavLink
                key={cat.slug}
                to={`/exambriefs/category/${cat.slug}`}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive ? "bg-emerald-800 text-white" : "text-emerald-100 hover:bg-emerald-900"
                  }`
                }
              >
                {cat.name}
              </NavLink>
            ))}
            <NavLink
              to="/exambriefs/dashboard"
              className={({ isActive }) =>
                `px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive ? "bg-emerald-800 text-white" : "text-emerald-100 hover:bg-emerald-900"
                }`
              }
            >
              My Workspace
            </NavLink>
            <Link
              to="/ai-exam-hub"
              className="px-3 py-2 rounded-md text-sm font-medium text-emerald-100 hover:bg-emerald-900"
            >
              AI Exam Hub
            </Link>
            <a
              href="/"
              className="ml-2 inline-flex items-center gap-1 px-3 py-2 text-sm text-emerald-300 hover:text-white"
            >
              News <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <button
            type="button"
            className="lg:hidden p-2 rounded-md hover:bg-emerald-900"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {open && (
          <div className="lg:hidden pb-4 flex flex-col gap-1">
            {EXAM_CATEGORIES.map((cat) => (
              <Link
                key={cat.slug}
                to={`/exambriefs/category/${cat.slug}`}
                onClick={() => setOpen(false)}
                className="flex min-h-[48px] items-center rounded-md px-3 text-base bg-emerald-900/60 hover:bg-emerald-800"
              >
                {cat.name}
              </Link>
            ))}
            <div className="mt-3 pt-3 border-t border-emerald-800 flex flex-col gap-1">
              <Link
                to="/exambriefs/dashboard"
                onClick={() => setOpen(false)}
                className="flex min-h-[48px] items-center rounded-md px-3 text-base font-medium bg-emerald-800 hover:bg-emerald-700"
              >
                My Workspace
              </Link>
              <Link
                to="/ai-exam-hub"
                onClick={() => setOpen(false)}
                className="flex min-h-[48px] items-center rounded-md px-3 text-base bg-emerald-900/60 hover:bg-emerald-800"
              >
                AI Exam Hub — JEE, NEET & CET
              </Link>
              <a
                href="/"
                className="flex min-h-[48px] items-center rounded-md px-3 text-base text-emerald-300 hover:bg-emerald-900"
              >
                Back to News
              </a>
            </div>
          </div>
        )}

      </nav>
    </header>
  );
}
