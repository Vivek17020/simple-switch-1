import { Link, useParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MathMarkdown } from "@/components/aiexamhub/MathMarkdown";
import { KnowledgePageShell } from "@/components/knowledge/KnowledgePageShell";
import { usePublicQuestion } from "@/hooks/use-public-knowledge";
import { getQuestionCanonicalUrl, questionPath } from "@/lib/knowledge-publication";

export default function KnowledgeQuestion() {
  const { questionSlug } = useParams<{ questionSlug: string }>();
  const { question, related, loading } = usePublicQuestion(questionSlug);

  const isEmpty = !loading && !question;
  const heading = question?.question_text?.slice(0, 90) ?? "Question";
  const options = question?.options_json ?? null;

  return (
    <KnowledgePageShell
      title={question?.seo_title ?? `${heading} — Solved Question`}
      description={
        question?.seo_description ??
        (question?.question_text
          ? `${question.question_text.replace(/\s+/g, " ").slice(0, 150)}`
          : "Solved exam question with a verified answer and explanation.")
      }
      canonical={question?.canonical_url ?? getQuestionCanonicalUrl(questionSlug ?? "")}
      crumbs={[
        { name: "Knowledge", path: "/knowledge" },
        { name: heading, path: questionPath(questionSlug ?? "") },
      ]}
      noindex={isEmpty}
    >
      {loading && <p className="text-muted-foreground">Loading…</p>}

      {isEmpty && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            <h1 className="mb-2 text-2xl font-bold text-foreground">Question not available</h1>
            This question is not published.{" "}
            <Link to="/knowledge" className="text-primary hover:underline">
              Browse the knowledge base
            </Link>
            .
          </CardContent>
        </Card>
      )}


      {question && (
        <article>
          <div className="mb-4 flex flex-wrap gap-2">
            {question.subject && <Badge variant="secondary">{question.subject}</Badge>}
            {question.difficulty && <Badge variant="outline">{question.difficulty}</Badge>}
            {question.exam_year && <Badge variant="outline">{question.exam_year}</Badge>}
          </div>

          <h1 className="mb-6 text-2xl font-bold leading-snug">
            <MathMarkdown>{question.question_text}</MathMarkdown>
          </h1>

          {options && Object.keys(options).length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 text-lg font-semibold">Options</h2>
              <ul className="space-y-2">
                {Object.entries(options).map(([key, value]) => (
                  <li key={key} className="rounded-md border p-3">
                    <span className="mr-2 font-semibold">{key}.</span>
                    <span>{value}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {question.correct_answer && (
            <section className="mb-8">
              <h2 className="mb-2 text-lg font-semibold">Answer</h2>
              <p className="font-medium">{question.correct_answer}</p>
            </section>
          )}

          {question.solution_markdown && (
            <section className="mb-10">
              <h2 className="mb-2 text-lg font-semibold">Solution</h2>
              <MathMarkdown>{question.solution_markdown}</MathMarkdown>
            </section>
          )}

          {related.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Related questions</h2>
              <ul className="space-y-2">
                {related.map((q) => (
                  <li key={q.id}>
                    <Link to={questionPath(q.slug)} className="text-primary hover:underline">
                      {q.question_text.slice(0, 160)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
      )}
    </KnowledgePageShell>
  );
}
