import { Link, useLocation } from "react-router-dom";
import { FileText, LayoutGrid, ListChecks, User } from "lucide-react";

const RESERVED = new Set(["category", "dashboard"]);

/**
 * Sticky bottom navigation shown only on small screens inside ExamBriefs,
 * so students can jump between exams, papers, practice and their workspace
 * without opening the hamburger menu.
 */
export function ExamBriefsMobileBar() {
  const { pathname } = useLocation();
  const segments = pathname.split("/").filter(Boolean); // ["exambriefs", ...]
  const maybeSlug = segments[1];
  const examSlug = maybeSlug && !RESERVED.has(maybeSlug) ? maybeSlug : null;

  const items = [
    { label: "Exams", to: "/exambriefs", icon: LayoutGrid },
    {
      label: "Papers",
      to: examSlug ? `/exambriefs/${examSlug}/papers` : "/previous-year-papers",
      icon: FileText,
    },
    {
      label: "Practice",
      to: examSlug ? `/exambriefs/${examSlug}/mock` : "/exambriefs",
      icon: ListChecks,
    },
    { label: "Workspace", to: "/exambriefs/dashboard", icon: User },
  ];

  return (
    <nav
      aria-label="ExamBriefs quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-emerald-800 bg-emerald-950/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const active = pathname === item.to;
          return (
            <li key={item.label}>
              <Link
                to={item.to}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  active ? "text-emerald-300" : "text-emerald-100/80"
                }`}
              >
                <item.icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default ExamBriefsMobileBar;
