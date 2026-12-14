import { Link, useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KnowledgePageShell } from "@/components/knowledge/KnowledgePageShell";
import { usePublicExamKnowledge } from "@/hooks/use-public-knowledge";
import { chapterPath, examPath, getExamCanonicalUrl } from "@/lib/knowledge-publication";

export default function KnowledgeExam() {
  const { exam: examSlug } = useParams<{ exam: string }>();
  const { exam, chapters, looseConcepts, loading } = usePublicExamKnowledge(examSlug);

  const isEmpty = !loading && (!exam || (chapters.length === 0 && looseConcepts.length === 0));
  const name = exam?.name ?? examSlug ?? "Exam";

  return (
    <KnowledgePageShell
      title={`${name} Knowledge Base — Concepts & Formulas`}
      description={
        exam?.description ??
        `Verified ${name} concepts, formulas and solved questions organised chapter by chapter.`
      }
      canonical={getExamCanonicalUrl(examSlug ?? "")}
      crumbs={[
        { name: "Knowledge", path: "/knowledge" },
        { name, path: examPath(examSlug ?? "") },
      ]}
      noindex={isEmpty}
    >
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">{name} Knowledge Base</h1>
        {exam?.description && <p className="mt-2 text-muted-foreground">{exam.description}</p>}
      </header>

      {loading && <p className="text-muted-foreground">Loading…</p>}

      {isEmpty && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Nothing published for this exam yet.{" "}
            <Link to="/knowledge" className="text-primary hover:underline">
              Browse all exams
            </Link>
            .
          </CardContent>
        </Card>
      )}

      {chapters.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-4 text-xl font-semibold">Chapters</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {chapters.map((chapter) => (
              <Link key={chapter.id} to={chapterPath(examSlug ?? "", chapter.slug)} className="block">
                <Card className="h-full transition-colors hover:border-primary">
                  <CardHeader>
                    <CardTitle className="text-lg">{chapter.title}</CardTitle>
                    {chapter.summary && <CardDescription>{chapter.summary}</CardDescription>}
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">
                    {chapter.conceptCount} published concepts
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {looseConcepts.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">Concepts</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {looseConcepts.map((concept) => (
              <li key={concept.id} className="rounded-md border p-3">
                {concept.chapter_id ? (
                  <span className="font-medium">{concept.name}</span>
                ) : (
                  <span className="font-medium">{concept.name}</span>
                )}
                {concept.kind && (
                  <span className="ml-2 text-xs uppercase tracking-wide text-muted-foreground">{concept.kind}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </KnowledgePageShell>
  );
}
