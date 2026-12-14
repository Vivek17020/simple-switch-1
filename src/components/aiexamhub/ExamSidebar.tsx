import { Link } from "react-router-dom";
import { BookOpen, FileText, Bot, Upload, Bookmark, ChevronRight } from "lucide-react";
import { Chapter, useBookmarks } from "@/hooks/use-ai-exam-hub";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Props {
  examSlug: string;
  chapters: Chapter[];
  activeChapterSlug?: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
  searchTerm?: string;
}

const QUICK_LINKS = [
  { tab: "notes", icon: BookOpen, label: "Formula sheets & notes" },
  { tab: "pyq", icon: FileText, label: "Past-year questions" },
  { tab: "tutor", icon: Bot, label: "AI Tutor workspace" },
  { tab: "upload", icon: Upload, label: "My private PDFs" },
];

export function ExamSidebar({ examSlug, chapters, activeChapterSlug, activeTab, onTabChange, searchTerm }: Props) {
  const { data: bookmarks } = useBookmarks();

  const filtered = searchTerm
    ? chapters.filter(
        (c) =>
          c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          c.subject.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    : chapters;

  const bySubject = filtered.reduce<Record<string, Chapter[]>>((acc, ch) => {
    (acc[ch.subject] ||= []).push(ch);
    return acc;
  }, {});

  return (
    <ScrollArea className="h-full">
      <nav className="space-y-7 p-4" aria-label="Exam navigation">
        <div>
          <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-widest text-aihub-muted">
            Quick actions
          </h2>
          <ul className="space-y-1">
            {QUICK_LINKS.map((link) => (
              <li key={link.tab}>
                <button
                  onClick={() => onTabChange(link.tab)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors",
                    activeTab === link.tab
                      ? "bg-aihub-brand-soft font-semibold text-aihub-brand-strong"
                      : "text-aihub-ink hover:bg-aihub-brand-soft/60",
                  )}
                >
                  <link.icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="truncate">{link.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-widest text-aihub-muted">
            Subjects & chapters
          </h2>
          {Object.keys(bySubject).length === 0 ? (
            <p className="px-1 text-sm text-aihub-muted">
              {searchTerm ? "Nothing matches that search." : "No chapters published for this exam yet."}
            </p>
          ) : (
            <div className="space-y-4">
              {Object.entries(bySubject).map(([subject, list]) => (
                <div key={subject}>
                  <p className="flex items-center justify-between px-1 pb-1.5 text-sm font-semibold text-aihub-ink">
                    <span className="truncate">{subject}</span>
                    <span className="ml-2 shrink-0 rounded-full bg-aihub-brand-soft px-2 py-0.5 text-[11px] font-medium text-aihub-brand-strong">
                      {list.length}
                    </span>
                  </p>
                  <ul className="space-y-0.5 border-l border-aihub-line pl-2">
                    {list.map((ch) => (
                      <li key={ch.id}>
                        <Link
                          to={`/ai-exam-hub/${examSlug}/${ch.slug}`}
                          className={cn(
                            "flex items-center gap-1 rounded-lg px-2 py-2 text-sm transition-colors",
                            activeChapterSlug === ch.slug
                              ? "bg-aihub-brand-soft font-medium text-aihub-brand-strong"
                              : "text-aihub-muted hover:bg-aihub-brand-soft/50 hover:text-aihub-ink",
                          )}
                        >
                          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{ch.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-widest text-aihub-muted">
            <Bookmark className="h-3.5 w-3.5" /> Saved questions
          </h2>
          {!bookmarks || bookmarks.length === 0 ? (
            <p className="px-1 text-sm text-aihub-muted">Bookmark a question to revise it later.</p>
          ) : (
            <ul className="space-y-2">
              {bookmarks.slice(0, 8).map((b: { id: string; pyq_questions?: { question_latex?: string; exam_year?: number | null } | null }) => (
                <li
                  key={b.id}
                  className="rounded-lg border border-aihub-line bg-aihub-surface px-3 py-2 text-xs text-aihub-muted"
                >
                  {b.pyq_questions?.exam_year && (
                    <span className="mr-1 font-semibold text-aihub-brand-strong">{b.pyq_questions.exam_year}</span>
                  )}
                  <span className="line-clamp-2">
                    {b.pyq_questions?.question_latex?.replace(/\$/g, "").slice(0, 70)}…
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </nav>
    </ScrollArea>
  );
}

export default ExamSidebar;
