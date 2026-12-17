import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate, useParams, useLocation } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import AIExamHubNavbar from "@/components/aiexamhub/AIExamHubNavbar";
import ExamSidebar from "@/components/aiexamhub/ExamSidebar";
import NotesTab from "@/components/aiexamhub/NotesTab";
import PYQTab from "@/components/aiexamhub/PYQTab";
import TutorTab from "@/components/aiexamhub/TutorTab";
import UploadTab from "@/components/aiexamhub/UploadTab";
import PaywallModal from "@/components/aiexamhub/PaywallModal";
import AIExamHubHero from "@/components/aiexamhub/AIExamHubHero";
import { SkeletonLines } from "@/components/aiexamhub/AIExamHubSkeletons";
import { BookOpen, FileText, Bot, Upload } from "lucide-react";
import {
  useExamCategories,
  useChapters,
  usePyqQuestions,
  useAiQuota,
  FREE_DAILY_QUERIES,
} from "@/hooks/use-ai-exam-hub";
import { useAdPause } from "@/components/ads/adsense-spa-handler";

const SITE = "https://www.thebulletinbriefs.in";
const DEFAULT_EXAM = "jee-main";

const TABS = [
  { value: "notes", label: "Notes", icon: BookOpen },
  { value: "pyq", label: "PYQs", icon: FileText },
  { value: "tutor", label: "AI Tutor", icon: Bot },
  { value: "upload", label: "My PDFs", icon: Upload },
];

export default function AIExamHubWorkspace() {
  const { examSlug = DEFAULT_EXAM, chapterSlug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const isPyqRoute = location.pathname.endsWith("/pyq");
  const [tab, setTab] = useState(isPyqRoute ? "pyq" : "notes");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [seedPrompt, setSeedPrompt] = useState<string>();

  const { data: categories } = useExamCategories();
  const category = categories?.find((c) => c.slug === examSlug);
  const { data: chapters = [], isLoading: chaptersLoading } = useChapters(category?.id);
  const { data: quota } = useAiQuota();

  const chapter = useMemo(
    () => (chapterSlug ? chapters.find((c) => c.slug === chapterSlug) : chapters[0]),
    [chapters, chapterSlug],
  );
  const { data: questions = [], isLoading: questionsLoading } = usePyqQuestions(chapter?.id);

  const subjectCount = useMemo(
    () => new Set(chapters.map((c) => c.subject).filter(Boolean)).size,
    [chapters],
  );
  const remaining = quota?.isPremium
    ? "Unlimited"
    : String(Math.max(0, FREE_DAILY_QUERIES - (quota?.used ?? 0)));
  const showHero = !chapterSlug;

  // Never monetise AI-generated conversations or private uploaded documents.
  useAdPause(tab === "tutor" || tab === "upload");

  // Keep empty chapter pages out of the index so no thin page carries ads.
  const isThin =
    !!chapterSlug &&
    !chaptersLoading &&
    !questionsLoading &&
    !(chapter?.notes_markdown ?? "").trim() &&
    questions.length === 0;

  useEffect(() => {
    setTab(isPyqRoute ? "pyq" : "notes");
  }, [isPyqRoute, chapterSlug]);

  const examName = category?.name ?? "AI Exam Hub";
  const canonicalPath = chapter
    ? `/ai-exam-hub/${examSlug}/${chapter.slug}${tab === "pyq" ? "/pyq" : ""}`
    : `/ai-exam-hub${examSlug ? `/${examSlug}` : ""}`;

  const title = chapter
    ? tab === "pyq"
      ? `${chapter.title} ${examName} PYQ — Previous Year Questions`
      : `${chapter.title} Formula Sheet & Notes — ${examName}`
    : `${examName} PYQ, Formula Sheets & AI Tutor`;

  const description = chapter
    ? tab === "pyq"
      ? `Solve ${examName} ${chapter.title} previous year questions with instant answers and step-by-step solutions.`
      : `${chapter.title} formula sheet and notes for ${examName} with every important formula, plus AI doubt solving.`
    : `Free ${examName} previous year questions, formula sheets and an AI tutor that solves your doubts step by step.`;

  const handleTabChange = (next: string) => {
    setTab(next);
    setMenuOpen(false);
    if (!chapter) return;
    if (next === "pyq") navigate(`/ai-exam-hub/${examSlug}/${chapter.slug}/pyq`, { replace: true });
    if (next === "notes") navigate(`/ai-exam-hub/${examSlug}/${chapter.slug}`, { replace: true });
  };

  const structuredData: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "AI Exam Hub", item: `${SITE}/ai-exam-hub` },
        { "@type": "ListItem", position: 2, name: examName, item: `${SITE}/ai-exam-hub/${examSlug}` },
        ...(chapter
          ? [{ "@type": "ListItem", position: 3, name: chapter.title, item: `${SITE}/ai-exam-hub/${examSlug}/${chapter.slug}` }]
          : []),
      ],
    },
  ];

  if (tab === "pyq" && questions.length) {
    structuredData.push({
      "@context": "https://schema.org",
      "@type": "Quiz",
      name: title,
      about: { "@type": "Thing", name: `${examName} ${chapter?.title ?? ""}`.trim() },
      hasPart: questions.slice(0, 10).map((q) => ({
        "@type": "Question",
        name: q.question_latex.replace(/\$/g, ""),
        acceptedAnswer: {
          "@type": "Answer",
          text: (q.options_json[q.correct_option] ?? q.correct_option).replace(/\$/g, ""),
        },
      })),
    });
  }

  return (
    <div className="aihub flex min-h-screen flex-col bg-aihub-bg text-aihub-ink">
      <Helmet>
        <title>{title.slice(0, 60)}</title>
        <meta name="description" content={description.slice(0, 158)} />
        <link rel="canonical" href={`${SITE}${canonicalPath}`} />
        {(isThin || tab === "tutor" || tab === "upload") && (
          <meta name="robots" content="noindex, follow" />
        )}
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description.slice(0, 158)} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
        <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      </Helmet>

      <AIExamHubNavbar
        examSlug={examSlug}
        onSearch={setSearch}
        onMenuClick={() => setMenuOpen(true)}
        onUpgradeClick={() => setPaywallOpen(true)}
      />

      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        <aside className="hidden w-72 shrink-0 border-r border-aihub-line bg-aihub-surface lg:block">
          <div className="sticky top-16 h-[calc(100vh-4rem)]">
            <ExamSidebar
              examSlug={examSlug}
              chapters={chapters}
              activeChapterSlug={chapter?.slug}
              activeTab={tab}
              onTabChange={handleTabChange}
              searchTerm={search}
            />
          </div>
        </aside>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-80 p-0">
            <ExamSidebar
              examSlug={examSlug}
              chapters={chapters}
              activeChapterSlug={chapter?.slug}
              activeTab={tab}
              onTabChange={handleTabChange}
              searchTerm={search}
            />
          </SheetContent>
        </Sheet>

        <main className="min-w-0 flex-1 space-y-5 p-4 sm:p-6">
          {showHero && (
            <AIExamHubHero
              examName={examName}
              description={category?.description}
              chapterCount={chapters.length}
              subjectCount={subjectCount}
              remaining={remaining}
              onTabChange={handleTabChange}
            />
          )}

          <Tabs value={tab} onValueChange={handleTabChange}>
            <div className="sticky top-16 z-30 -mx-4 mb-5 bg-aihub-bg/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
              <TabsList className="grid h-auto w-full grid-cols-4 gap-1 rounded-xl border border-aihub-line bg-aihub-surface p-1">
                {TABS.map((t) => (
                  <TabsTrigger
                    key={t.value}
                    value={t.value}
                    className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-aihub-muted data-[state=active]:bg-aihub-brand data-[state=active]:text-white data-[state=active]:shadow-sm sm:text-sm"
                  >
                    <t.icon className="h-4 w-4" aria-hidden />
                    <span className="hidden xs:inline sm:inline">{t.label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <TabsContent value="notes">
              {chaptersLoading ? (
                <div className="rounded-2xl border border-aihub-line bg-aihub-surface p-6">
                  <SkeletonLines count={8} />
                </div>
              ) : (
              <NotesTab
                chapter={chapter}
                examName={examName}
                onAskAI={() => {
                  setSeedPrompt(`Explain ${chapter?.title ?? examName} in simple terms`);
                  setTab("tutor");
                }}
              />
              )}
            </TabsContent>

            <TabsContent value="pyq">
              <PYQTab
                questions={questions}
                chapterTitle={chapter?.title}
                examName={examName}
                isLoading={questionsLoading || chaptersLoading}
              />
            </TabsContent>

            <TabsContent value="tutor">
              <TutorTab
                examName={examName}
                chapterId={chapter?.id}
                chapterTitle={chapter?.title}
                seedPrompt={seedPrompt}
                onQuotaExceeded={() => setPaywallOpen(true)}
              />
            </TabsContent>

            <TabsContent value="upload">
              <UploadTab />
            </TabsContent>
          </Tabs>
        </main>
      </div>

      <footer className="border-t border-aihub-line bg-aihub-surface">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-aihub-muted sm:px-6">
          <span className="font-medium text-aihub-ink">More from The Bulletin Briefs</span>
          <Link to="/" className="hover:text-aihub-brand">Latest News</Link>
          <Link to="/exambriefs" className="hover:text-aihub-brand">ExamBriefs — Government exams</Link>
          <Link to="/upscbriefs" className="hover:text-aihub-brand">UPSC Briefs</Link>
          <Link to="/web3forindia" className="hover:text-aihub-brand">Web3 for India — Tech skills</Link>
        </div>
      </footer>

      <PaywallModal open={paywallOpen} onOpenChange={setPaywallOpen} />
    </div>

  );
}
