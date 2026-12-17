import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { CalendarDays, ExternalLink, FileText, ListChecks } from "lucide-react";
import DOMPurify from "dompurify";
import type { LinkedArticle } from "@/hooks/use-exams";
import { useExam, useExamArticles, useExamHubSections, useExamImportantDates } from "@/hooks/use-exams";
import { useExamPaperIds } from "@/hooks/use-exam-practice";
import { PracticeModes } from "@/components/exambriefs/practice-modes";
import { CONTENT_TYPE_LABELS, HUB_SECTION_LABELS } from "./exam-categories";
import { CONTENT_TYPE_ORDER } from "@/lib/exam-links";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";


const BASE = "https://www.thebulletinbriefs.in";

const STATUS_STYLES: Record<string, string> = {
  live: "bg-emerald-100 text-emerald-800",
  upcoming: "bg-amber-100 text-amber-800",
  closed: "bg-slate-200 text-slate-700",
};

export default function ExamHubPage() {
  const { examSlug } = useParams();
  const { data: exam, isLoading } = useExam(examSlug);
  const { data: sections = [] } = useExamHubSections(exam?.id);
  const { data: dates = [] } = useExamImportantDates(exam?.id);
  const { data: linked = [] } = useExamArticles(exam?.id);
  const { data: paperIds = [] } = useExamPaperIds(exam);


  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 space-y-4">
        <div className="h-10 w-2/3 bg-slate-200 animate-pulse rounded" />
        <div className="h-40 bg-slate-200 animate-pulse rounded" />
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Helmet>
          <title>Exam hub not found | ExamBriefs</title>
          <meta name="robots" content="noindex, follow" />
        </Helmet>
        <h1 className="text-2xl font-bold text-slate-900">Exam hub not found</h1>
        <p className="text-slate-600 mt-2">
          Browse all <Link to="/exambriefs" className="text-emerald-700 underline">exam hubs</Link>.
        </p>
      </div>
    );
  }

  const url = `${BASE}/exambriefs/${exam.slug}`;
  const grouped = linked.reduce<Record<string, typeof linked>>((acc, item) => {
    (acc[item.content_type] ||= []).push(item);
    return acc;
  }, {});

  const faqSection = sections.find((s) => s.section_key === "faq");
  const faqItems = parseFaq(faqSection?.content);

  return (
    <>
      <Helmet>
        <title>{(exam.seo_title || `${exam.exam_name} — Syllabus, Eligibility, Papers & Updates`).slice(0, 65)}</title>
        <meta
          name="description"
          content={(exam.seo_description || exam.short_description || `${exam.exam_name} exam hub: eligibility, syllabus, exam pattern, salary, cut offs, previous year papers and latest updates.`).slice(0, 158)}
        />
        <link rel="canonical" href={url} />
      </Helmet>
      <BreadcrumbSchema
        items={[
          { name: "Home", url: BASE },
          { name: "ExamBriefs", url: `${BASE}/exambriefs` },
          { name: exam.exam_name, url },
        ]}
      />
      {faqItems.length > 0 && (
        <Helmet>
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: faqItems.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            })}
          </script>
        </Helmet>
      )}

      {/* Status banner */}
      <section className="bg-emerald-950 text-emerald-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <nav className="text-sm text-emerald-300 mb-3">
            <Link to="/exambriefs" className="hover:text-white">ExamBriefs</Link>
            <span className="mx-2">/</span>
            <span className="text-emerald-100">{exam.exam_name}</span>
          </nav>
          <h1 className="text-3xl sm:text-4xl font-bold">{exam.exam_name}</h1>
          {exam.organization && <p className="mt-2 text-emerald-200">{exam.organization}</p>}
          {exam.short_description && <p className="mt-3 max-w-2xl text-emerald-100/85">{exam.short_description}</p>}

          <dl className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <Fact label="Level" value={exam.exam_level} />
            <Fact label="Mode" value={exam.mode} />
            <Fact label="Frequency" value={exam.frequency} />
            <Fact label="Negative marking" value={exam.negative_marking} />
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/exambriefs/${exam.slug}/papers`}
              className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-400"
            >
              <FileText className="h-4 w-4" aria-hidden="true" /> Previous year papers
            </Link>
            <Link
              to={`/exambriefs/${exam.slug}/mock`}
              className="inline-flex items-center gap-2 rounded-md border border-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-900"
            >
              <ListChecks className="h-4 w-4" aria-hidden="true" /> Mock tests
            </Link>
            {exam.official_url && (
              <a
                href={exam.official_url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-2 rounded-md border border-emerald-700 px-4 py-2 text-sm hover:bg-emerald-900"
              >
                Official website <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <PracticeModes exam={exam} paperIds={paperIds} />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-2 space-y-10">

          {sections.length > 0 &&
            sections.map((s) => (
              <section key={s.id} id={s.section_key}>
                <h2 className="text-2xl font-bold text-slate-900 mb-3">
                  {s.title || HUB_SECTION_LABELS[s.section_key] || s.section_key}
                </h2>
                <div
                  className="prose prose-slate max-w-none"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(s.content || "") }}
                />
              </section>
            ))}

          <section>
            <h2 className="text-2xl font-bold text-slate-900 mb-4">Latest {exam.exam_name} coverage</h2>
            {Object.keys(grouped).length === 0 ? (
              <p className="text-slate-600">
                No {exam.exam_name} notifications, results or admit cards have been published yet. New updates appear
                here automatically. Meanwhile, see{" "}
                <Link to={`/exambriefs/${exam.slug}/papers`} className="text-emerald-700 underline">
                  previous year papers
                </Link>
                .
              </p>
            ) : (
              <div className="space-y-6">
                {CONTENT_TYPE_ORDER.filter((type) => grouped[type]?.length).map((type) => (
                  <HubSection key={type} type={type} items={grouped[type]} />
                ))}
                {Object.keys(grouped)
                  .filter((type) => !(CONTENT_TYPE_ORDER as readonly string[]).includes(type))
                  .map((type) => (
                    <HubSection key={type} type={type} items={grouped[type]} />
                  ))}
              </div>
            )}
          </section>

          {sections.length === 0 && Object.keys(grouped).length === 0 && (
            <p className="text-slate-600">
              Detailed {exam.exam_name} guides are being published.
            </p>
          )}

        </div>

        <aside className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900 mb-3">
              <CalendarDays className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Important dates
            </h2>
            {dates.length === 0 ? (
              <p className="text-sm text-slate-600">Dates will be updated as soon as they are announced.</p>
            ) : (
              <ol className="space-y-3">
                {dates.map((d) => (
                  <li key={d.id} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{d.label}</p>
                      <p className="text-xs text-slate-500">
                        {d.date_text || (d.event_date ? new Date(d.event_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "To be announced")}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${STATUS_STYLES[d.status] || STATUS_STYLES.upcoming}`}>
                      {d.status}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {exam.subjects && exam.subjects.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900 mb-3">Subjects covered</h2>
              <div className="flex flex-wrap gap-2">
                {exam.subjects.map((s) => (
                  <span key={s} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{s}</span>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

const SECTION_LIMIT = 8;

/** Renders one content-type group. Titles + excerpts only — never article body text. */
function HubSection({ type, items }: { type: string; items: LinkedArticle[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, SECTION_LIMIT);

  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-2">
        {CONTENT_TYPE_LABELS[type] || type}
      </h3>
      <ul className="space-y-2">
        {visible.map(({ article }) => (
          <li key={article.id}>
            <a href={`/article/${article.slug}`} className="text-emerald-800 hover:underline font-medium">
              {article.title}
            </a>
            {article.excerpt && <p className="text-sm text-slate-600 line-clamp-2">{article.excerpt}</p>}
          </li>
        ))}
      </ul>
      {items.length > SECTION_LIMIT && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 text-sm font-medium text-emerald-700 hover:underline"
        >
          {expanded ? "Show less" : `View all ${items.length}`}
        </button>
      )}
    </div>
  );
}


function Fact({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-emerald-300/80 text-xs uppercase tracking-wide">{label}</dt>
      <dd className="text-emerald-50">{value}</dd>
    </div>
  );
}

/** FAQ content is authored as "Q: ...\nA: ..." blocks or <h3>/<p> pairs. */
function parseFaq(content?: string | null): { q: string; a: string }[] {
  if (!content) return [];
  const text = content.replace(/<[^>]+>/g, "\n");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const out: { q: string; a: string }[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    const q = lines[i].match(/^Q[:.)]\s*(.+)/i);
    const a = lines[i + 1].match(/^A[:.)]\s*(.+)/i);
    if (q && a) {
      out.push({ q: q[1], a: a[1] });
      i++;
    }
  }
  return out;
}
