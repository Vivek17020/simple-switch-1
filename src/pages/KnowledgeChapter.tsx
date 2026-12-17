import { Link, useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KnowledgePageShell } from "@/components/knowledge/KnowledgePageShell";
import { usePublicChapterKnowledge } from "@/hooks/use-public-knowledge";
import {
  chapterPath,
  conceptPath,
  examPath,
  getChapterCanonicalUrl,
  questionPath,
} from "@/lib/knowledge-publication";

export default function KnowledgeChapter() {
  const { exam: examSlug, chapter: chapterSlug } = useParams<{ exam: string; chapter: string }>();
  const { exam, chapter, concepts, questions, loading } = usePublicChapterKnowledge(examSlug, chapterSlug);

  const isEmpty = !loading && (!chapter || (concepts.length === 0 && questions.length === 0));
  const title = chapter?.title ?? chapterSlug ?? "Chapter";
  const examName = exam?.name ?? examSlug ?? "Exam";

  return (
    <KnowledgePageShell
      title={chapter?.seo_title ?? `${title} — ${examName} Concepts & Questions`}
      description={
        chapter?.seo_description ??
        chapter?.summary ??
        `Published ${title} concepts, formulas and solved questions for ${examName}.`
      }
      canonical={getChapterCanonicalUrl(examSlug ?? "", chapterSlug ?? "")}
      crumbs={[
        { name: "Knowledge", path: "/knowledge" },
        { name: examName, path: examPath(examSlug ?? "") },
        { name: title, path: chapterPath(examSlug ?? "", chapterSlug ?? "") },
      ]}
      noindex={isEmpty}
    >
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {chapter?.subject && <p className="mt-1 text-sm text-muted-foreground">{chapter.subject}</p>}
        {chapter?.summary && <p className="mt-2 text-muted-foreground">{chapter.summary}</p>}
      </header>

      {loading && <p className="text-muted-foreground">Loading…</p>}

      {isEmpty && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Nothing published in this chapter yet.{" "}
            <Link to={examPath(examSlug ?? "")} className="text-primary hover:underline">
              Back to {examName}
            </Link>
            .
          </CardContent>
        </Card>
      )}

      {concepts.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-4 text-xl font-semibold">Concepts &amp; formulas</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {concepts.map((concept) => (
              <Link
                key={concept.id}
                to={conceptPath(examSlug ?? "", chapterSlug ?? "", concept.slug)}
                className="block"
              >
                <Card className="h-full transition-colors hover:border-primary">
                  <CardHeader>
                    <CardTitle className="text-lg">{concept.name}</CardTitle>
                    {concept.kind && <CardDescription className="uppercase text-xs">{concept.kind}</CardDescription>}
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {questions.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">Solved questions</h2>
          <ul className="space-y-2">
            {questions.map((q) => (
              <li key={q.id}>
                <Link to={questionPath(q.slug)} className="text-primary hover:underline">
                  {q.question_text.slice(0, 160)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </KnowledgePageShell>
  );
}
