import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Check, Loader2, Sparkles, X } from "lucide-react";
import type {
  ArticleGenerationResult,
  GeneratedArticle,
  GeneratedQuestion,
  GenerationRun,
  QuestionGenerationResult,
} from "@/hooks/use-knowledge-generation";

interface ApprovedConcept {
  id: string;
  name: string;
  subject: string | null;
  chapter_id: string | null;
  exam_category_id: string | null;
}

export function useApprovedConcepts() {
  const [concepts, setConcepts] = useState<ApprovedConcept[]>([]);

  useEffect(() => {
    let active = true;
    supabase
      .from("knowledge_concepts")
      .select("id, name, subject, chapter_id, exam_category_id")
      .eq("status", "approved")
      .eq("verification_status", "verified")
      .order("name")
      .limit(200)
      .then(({ data }) => {
        if (active) setConcepts((data as ApprovedConcept[]) || []);
      });
    return () => {
      active = false;
    };
  }, []);

  return concepts;
}

const ANY = "any";

function ScopeFields({
  concepts,
  conceptId,
  setConceptId,
  subject,
  setSubject,
}: {
  concepts: ApprovedConcept[];
  conceptId: string;
  setConceptId: (v: string) => void;
  subject: string;
  setSubject: (v: string) => void;
}) {
  const subjects = useMemo(
    () => [...new Set(concepts.map((c) => c.subject).filter(Boolean))] as string[],
    [concepts],
  );

  return (
    <>
      <div className="space-y-1.5">
        <Label>Subject</Label>
        <Select value={subject || ANY} onValueChange={(v) => setSubject(v === ANY ? "" : v)}>
          <SelectTrigger>
            <SelectValue placeholder="Any subject" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any subject</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label>Concept</Label>
        <Select value={conceptId || ANY} onValueChange={(v) => setConceptId(v === ANY ? "" : v)}>
          <SelectTrigger>
            <SelectValue placeholder="All approved concepts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>All approved concepts</SelectItem>
            {concepts.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}

export function GenerateQuestionsPanel({
  busy,
  onGenerate,
}: {
  busy: boolean;
  onGenerate: (input: {
    concept_id: string | null;
    subject: string | null;
    question_type: string;
    difficulty: string;
    count: number;
    language: string;
  }) => Promise<QuestionGenerationResult>;
}) {
  const { toast } = useToast();
  const concepts = useApprovedConcepts();
  const [conceptId, setConceptId] = useState("");
  const [subject, setSubject] = useState("");
  const [questionType, setQuestionType] = useState("mcq_single");
  const [difficulty, setDifficulty] = useState("medium");
  const [count, setCount] = useState(5);
  const [result, setResult] = useState<QuestionGenerationResult | null>(null);

  const run = async () => {
    setResult(null);
    try {
      const res = await onGenerate({
        concept_id: conceptId || null,
        subject: subject || null,
        question_type: questionType,
        difficulty,
        count,
        language: "en",
      });
      setResult(res);
      toast({
        title: `Generation ${res.status}`,
        description: `${res.accepted} accepted · ${res.duplicates} duplicates · ${res.rejected} rejected`,
      });
    } catch (err) {
      toast({
        title: "Generation failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Generate practice questions</CardTitle>
        <CardDescription>
          Grounded in approved + verified knowledge only. Output is AI derived and lands in review — never published.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <ScopeFields
            concepts={concepts}
            conceptId={conceptId}
            setConceptId={setConceptId}
            subject={subject}
            setSubject={setSubject}
          />
          <div className="space-y-1.5">
            <Label>Question type</Label>
            <Select value={questionType} onValueChange={setQuestionType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mcq_single">MCQ (single answer)</SelectItem>
                <SelectItem value="mcq_multiple">MCQ (multiple answers)</SelectItem>
                <SelectItem value="true_false">True / False</SelectItem>
                <SelectItem value="numerical">Numerical</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Difficulty</Label>
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="easy">Easy</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="hard">Hard</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Number of questions (max 50)</Label>
            <Input
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
            />
          </div>
        </div>

        <Button onClick={run} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
          Generate
        </Button>

        {!concepts.length && (
          <p className="text-sm text-muted-foreground flex gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            No approved + verified concepts yet. Approve concepts in the Concepts tab first.
          </p>
        )}

        {result && (
          <div className="rounded-md border p-3 text-sm space-y-1">
            <div className="flex flex-wrap gap-2">
              <Badge variant={result.status === "completed" ? "default" : "secondary"}>{result.status}</Badge>
              <Badge variant="outline">{result.accepted} accepted</Badge>
              <Badge variant="outline">{result.duplicates} duplicates</Badge>
              <Badge variant="outline">{result.rejected} rejected</Badge>
              <Badge variant="outline">{result.source_chunks} source chunks</Badge>
              <Badge variant="outline">{result.model}</Badge>
            </div>
            {result.errors?.length > 0 && (
              <p className="text-destructive">{result.errors.join(" | ")}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function GenerateArticlePanel({
  busy,
  onGenerate,
}: {
  busy: boolean;
  onGenerate: (input: {
    concept_id: string | null;
    subject: string | null;
    length: string;
    language: string;
  }) => Promise<ArticleGenerationResult>;
}) {
  const { toast } = useToast();
  const concepts = useApprovedConcepts();
  const [conceptId, setConceptId] = useState("");
  const [subject, setSubject] = useState("");
  const [length, setLength] = useState("medium");
  const [result, setResult] = useState<ArticleGenerationResult | null>(null);

  const run = async () => {
    setResult(null);
    try {
      const res = await onGenerate({
        concept_id: conceptId || null,
        subject: subject || null,
        length,
        language: "en",
      });
      setResult(res);
      toast({ title: `Article generation ${res.status}`, description: `${res.accepted} draft(s) created` });
    } catch (err) {
      toast({
        title: "Article generation failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Generate article draft</CardTitle>
        <CardDescription>
          Reorganises approved source material into a draft. No public route, no sitemap entry, no indexing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <ScopeFields
            concepts={concepts}
            conceptId={conceptId}
            setConceptId={setConceptId}
            subject={subject}
            setSubject={setSubject}
          />
          <div className="space-y-1.5">
            <Label>Article length</Label>
            <Select value={length} onValueChange={setLength}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="short">Short</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="long">Long</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button onClick={run} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
          Generate article
        </Button>

        {result && (
          <div className="rounded-md border p-3 text-sm space-y-1">
            <div className="flex flex-wrap gap-2">
              <Badge variant={result.status === "completed" ? "default" : "secondary"}>{result.status}</Badge>
              <Badge variant="outline">{result.accepted} accepted</Badge>
              <Badge variant="outline">{result.rejected} rejected</Badge>
              <Badge variant="outline">{result.source_chunks} source chunks</Badge>
            </div>
            {result.errors?.length > 0 && <p className="text-destructive">{result.errors.join(" | ")}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function GeneratedQuestionCard({
  question,
  onDecide,
}: {
  question: GeneratedQuestion;
  onDecide: (id: string, decision: "approve" | "reject" | "duplicate") => Promise<void>;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>AI DERIVED</Badge>
          <Badge variant="outline">{question.question_type}</Badge>
          {question.difficulty && <Badge variant="secondary">{question.difficulty}</Badge>}
          <Badge variant="outline">quality {question.quality_score ?? "—"}</Badge>
          <Badge variant="outline">grounding {question.grounding_score ?? "—"}</Badge>
          <Badge variant="outline">confidence {question.generation_confidence ?? "—"}</Badge>
          {question.status === "duplicate" && <Badge variant="destructive">duplicate</Badge>}
          {!question.is_published && <Badge variant="secondary">not published</Badge>}
        </div>
        <CardTitle className="text-base font-medium leading-relaxed pt-2">{question.question_text}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {question.options_json && (
          <ul className="space-y-1">
            {Object.entries(question.options_json).map(([label, value]) => (
              <li key={label} className={label === question.correct_answer ? "font-semibold" : ""}>
                {label}. {value}
              </li>
            ))}
          </ul>
        )}
        {question.correct_answer && (
          <p>
            <span className="text-muted-foreground">Answer:</span> {question.correct_answer}
          </p>
        )}
        {question.solution_markdown && <p className="text-muted-foreground">{question.solution_markdown}</p>}
        {question.calculation_check && (
          <p className="text-muted-foreground font-mono text-xs">{question.calculation_check}</p>
        )}
        {question.duplicate_warning && (
          <p className="text-destructive flex gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            {question.duplicate_warning}
          </p>
        )}

        <Separator />
        <div className="space-y-1">
          <p className="text-xs uppercase text-muted-foreground">Source provenance</p>
          {question.knowledge_generated_question_sources?.map((s) => (
            <p key={s.id} className="text-xs text-muted-foreground">
              Doc {s.document_id?.slice(0, 8) ?? "—"} · Page {s.page_number ?? "—"} · {s.source_excerpt?.slice(0, 220)}
            </p>
          ))}
        </div>

        <div className="flex gap-2 pt-1">
          <Button size="sm" onClick={() => onDecide(question.id, "approve")}>
            <Check className="h-4 w-4 mr-1" /> Approve
          </Button>
          <Button size="sm" variant="outline" onClick={() => onDecide(question.id, "duplicate")}>
            Mark duplicate
          </Button>
          <Button size="sm" variant="destructive" onClick={() => onDecide(question.id, "reject")}>
            <X className="h-4 w-4 mr-1" /> Reject
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function GeneratedArticleCard({
  article,
  onDecide,
  onRegenerate,
}: {
  article: GeneratedArticle;
  onDecide: (id: string, decision: "approve" | "reject") => Promise<void>;
  /** Regeneration always produces a NEW candidate; the current record is never overwritten. */
  onRegenerate?: (article: GeneratedArticle) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>AI DERIVED</Badge>
          <Badge variant="outline">{article.status}</Badge>
          <Badge variant="outline">quality {article.quality_score ?? "—"}</Badge>
          <Badge variant="outline">grounding {article.grounding_score ?? "—"}</Badge>
          <Badge variant="outline">confidence {article.generation_confidence ?? "—"}</Badge>
          <Badge variant="secondary">draft only — not published</Badge>
        </div>
        <CardTitle className="text-base pt-2">{article.title}</CardTitle>
        {article.excerpt && <CardDescription>{article.excerpt}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <Button size="sm" variant="outline" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide draft" : "Show draft"}
        </Button>
        {open && (
          <pre className="whitespace-pre-wrap text-xs bg-muted rounded-md p-3 max-h-[420px] overflow-auto">
            {article.content_markdown}
          </pre>
        )}

        <Separator />
        <div className="space-y-1">
          <p className="text-xs uppercase text-muted-foreground">Source pages</p>
          {article.knowledge_article_sources?.map((s) => (
            <p key={s.id} className="text-xs text-muted-foreground">
              Page {s.page_number ?? "—"} · {s.source_excerpt?.slice(0, 180)}
            </p>
          ))}
        </div>

        <div className="flex gap-2 pt-1">
          <Button size="sm" onClick={() => onDecide(article.id, "approve")}>
            <Check className="h-4 w-4 mr-1" /> Approve
          </Button>
          {onRegenerate && (
            <Button size="sm" variant="outline" onClick={() => onRegenerate(article)}>
              <Sparkles className="h-4 w-4 mr-1" /> Regenerate
            </Button>
          )}
          <Button size="sm" variant="destructive" onClick={() => onDecide(article.id, "reject")}>
            <X className="h-4 w-4 mr-1" /> Reject
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function GenerationRunsList({
  runs,
  onRetry,
  busy,
}: {
  runs: GenerationRun[];
  onRetry?: (run: GenerationRun) => Promise<unknown>;
  busy?: boolean;
}) {
  if (!runs.length) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Recent generation runs</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {runs.slice(0, 8).map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-2">
            <Badge variant={r.status === "completed" ? "default" : r.status === "failed" ? "destructive" : "secondary"}>
              {r.status}
            </Badge>
            <span className="text-muted-foreground">
              {r.generation_type} · {r.accepted_count}/{r.requested_count} accepted · {r.duplicate_count} dup ·{" "}
              {r.rejected_count} rejected {r.model ? `· ${r.model}` : ""}
            </span>
            {r.error_message && <span className="text-destructive text-xs">{r.error_message}</span>}
            {onRetry && (r.status === "partial" || r.status === "failed") && (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onRetry(r)}>
                Retry
              </Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
