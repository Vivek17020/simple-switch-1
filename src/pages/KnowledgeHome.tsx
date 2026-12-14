import { Link } from "react-router-dom";
import { BookOpen, Sigma } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KnowledgePageShell } from "@/components/knowledge/KnowledgePageShell";
import { usePublicKnowledgeExams } from "@/hooks/use-public-knowledge";
import { examPath, getKnowledgeHomeCanonicalUrl } from "@/lib/knowledge-publication";

export default function KnowledgeHome() {
  const { exams, loading } = usePublicKnowledgeExams();
  const isEmpty = !loading && exams.length === 0;

  return (
    <KnowledgePageShell
      title="Knowledge Base — Exam Concepts, Formulas & Questions"
      description="Browse verified exam concepts, formulas and solved questions organised by exam and chapter."
      canonical={getKnowledgeHomeCanonicalUrl()}
      crumbs={[{ name: "Knowledge", path: "/knowledge" }]}
      noindex={isEmpty}
    >
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Knowledge Base</h1>
        <p className="mt-2 text-muted-foreground">
          Verified concepts, formulas and solved questions, organised exam by exam.
        </p>
      </header>

      {loading && <p className="text-muted-foreground">Loading…</p>}

      {isEmpty && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            No published knowledge yet. Please check back soon.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {exams.map((exam) => (
          <Link key={exam.id} to={examPath(exam.slug)} className="block">
            <Card className="h-full transition-colors hover:border-primary">
              <CardHeader>
                <CardTitle className="text-xl">{exam.name}</CardTitle>
                {exam.description && <CardDescription>{exam.description}</CardDescription>}
              </CardHeader>
              <CardContent className="flex gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Sigma className="h-4 w-4" aria-hidden="true" />
                  {exam.conceptCount} concepts
                </span>
                <span className="flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  {exam.questionCount} questions
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </KnowledgePageShell>
  );
}
