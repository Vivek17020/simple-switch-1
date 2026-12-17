import { Link, useParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { MathMarkdown } from "@/components/aiexamhub/MathMarkdown";
import { KnowledgePageShell } from "@/components/knowledge/KnowledgePageShell";
import { usePublicConcept } from "@/hooks/use-public-knowledge";
import {
  chapterPath,
  conceptPath,
  examPath,
  getConceptCanonicalUrl,
  questionPath,
} from "@/lib/knowledge-publication";

export default function KnowledgeConcept() {
  const { exam: examSlug, chapter: chapterSlug, concept: conceptSlug } = useParams<{
    exam: string;
    chapter: string;
    concept: string;
  }>();
  const { exam, chapter, concept, children, questions, loading } = usePublicConcept(
    examSlug,
    chapterSlug,
    conceptSlug,
  );

  const isEmpty = !loading && !concept;
  const name = concept?.name ?? conceptSlug ?? "Concept";
  const examName = exam?.name ?? examSlug ?? "Exam";
  const chapterTitle = chapter?.title ?? chapterSlug ?? "Chapter";

  const plainDescription = (concept?.description_markdown ?? "")
    .replace(/[#*_`$>\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return (
    <KnowledgePageShell
      title={`${name} — ${chapterTitle} | ${examName}`}
      description={
        plainDescription.slice(0, 155) || `${name}: verified ${chapterTitle} concept for ${examName} preparation.`
      }
      canonical={getConceptCanonicalUrl(examSlug ?? "", chapterSlug ?? "", conceptSlug ?? "")}
      crumbs={[
        { name: "Knowledge", path: "/knowledge" },
        { name: examName, path: examPath(examSlug ?? "") },
        { name: chapterTitle, path: chapterPath(examSlug ?? "", chapterSlug ?? "") },
        { name, path: conceptPath(examSlug ?? "", chapterSlug ?? "", conceptSlug ?? "") },
      ]}
      noindex={isEmpty}
    >
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
        <p className="mt-1 text-sm uppercase tracking-wide text-muted-foreground">
          {[concept?.kind, concept?.subject].filter(Boolean).join(" · ")}
        </p>
      </header>

      {loading && <p className="text-muted-foreground">Loading…</p>}

      {isEmpty && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            This concept is not published.{" "}
            <Link to="/knowledge" className="text-primary hover:underline">
              Browse the knowledge base
            </Link>
            .
          </CardContent>
        </Card>
      )}

      {concept?.latex && (
        <Card className="mb-6">
          <CardContent className="py-6">
            <MathMarkdown>{`$$${concept.latex}$$`}</MathMarkdown>
          </CardContent>
        </Card>
      )}

      {concept?.description_markdown && (
        <article className="mb-10">
          <MathMarkdown>{concept.description_markdown}</MathMarkdown>
        </article>
      )}

      {children.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 text-xl font-semibold">Related concepts</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {children.map((child) => (
              <li key={child.id}>
                <Link
                  to={conceptPath(examSlug ?? "", chapterSlug ?? "", child.slug)}
                  className="text-primary hover:underline"
                >
                  {child.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {questions.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">Practice questions</h2>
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
