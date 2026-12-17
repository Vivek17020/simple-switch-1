import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAdminCorpus } from "@/hooks/use-admin-corpus";
import {
  useKnowledgeReview,
  type ReviewConcept,
  type ReviewQuestion,
} from "@/hooks/use-knowledge-review";
import { useKnowledgeGeneration } from "@/hooks/use-knowledge-generation";
import { KnowledgeQADashboard } from "@/components/admin/knowledge/KnowledgeQADashboard";
import { KnowledgePublicationPanel } from "@/components/admin/knowledge/KnowledgePublicationPanel";

import {
  GenerateArticlePanel,
  GenerateQuestionsPanel,
  GeneratedArticleCard,
  GeneratedQuestionCard,
  GenerationRunsList,
} from "@/components/admin/knowledge-generation-panel";
import { AlertTriangle, Check, Copy, FileText, Loader2, Play, RefreshCw, X } from "lucide-react";

const QUALITY_TONE = (score: number | null) =>
  score === null ? "secondary" : score >= 0.8 ? "default" : score >= 0.6 ? "secondary" : "destructive";

export default function AdminKnowledgeReview() {
  const { toast } = useToast();
  const { documents } = useAdminCorpus();
  const [documentId, setDocumentId] = useState<string>("all");
  const scopedId = documentId === "all" ? null : documentId;

  const {
    questions,
    concepts,
    runs,
    loading,
    busy,
    refresh,
    runExtraction,
    saveQuestion,
    decideQuestion,
    saveConcept,
    decideConcept,
  } = useKnowledgeReview(scopedId);

  const {
    generatedQuestions,
    articles,
    runs: generationRuns,
    loading: generationLoading,
    busy: generationBusy,
    generateQuestions,
    generateArticle,
    decideGeneratedQuestion,
    decideArticle,
    regenerateArticle,
  } = useKnowledgeGeneration();

  /** Origin filter: canonical source extractions vs AI-derived generations. */
  const [originFilter, setOriginFilter] = useState<"all" | "source" | "generated">("all");
  const visibleQuestions = useMemo(
    () => (originFilter === "generated" ? [] : questions.filter((q) => originFilter === "all" || q.origin === "source")),
    [questions, originFilter],
  );
  const visibleGeneratedQuestions = useMemo(
    () => (originFilter === "source" ? [] : generatedQuestions),
    [generatedQuestions, originFilter],
  );

  const latestRun = runs[0];

  const stats = useMemo(
    () => ({
      questions: questions.length,
      concepts: concepts.length,
      flagged: questions.filter((q) => q.duplicate_of_id || (q.quality_score ?? 0) < 0.6).length,
    }),
    [questions, concepts],
  );

  const handleExtract = async () => {
    if (!scopedId) {
      toast({ title: "Pick a document", description: "Choose an admin corpus document to extract from." });
      return;
    }
    try {
      const result = await runExtraction(scopedId);
      toast({
        title: `Extraction ${result.status}`,
        description: `${result.processed_chunks}/${result.total_chunks} chunks · ${result.questions_extracted} questions · ${result.concepts_extracted} concepts · ${result.duplicates_detected} duplicates`,
      });
    } catch (err) {
      toast({
        title: "Extraction failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Knowledge Review</h1>
          <p className="text-sm text-muted-foreground">
            Source-grounded extractions await approval here. Nothing is published from this screen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={documentId} onValueChange={setDocumentId}>
            <SelectTrigger className="w-[280px]">
              <SelectValue placeholder="All documents" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All documents</SelectItem>
              {documents.map((doc) => (
                <SelectItem key={doc.id} value={doc.id}>
                  {doc.title || doc.file_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={refresh} disabled={loading}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button onClick={handleExtract} disabled={busy || !scopedId}>
            {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Play className="h-4 w-4 mr-2" />}
            Run extraction
          </Button>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Questions awaiting review" value={stats.questions} />
        <StatCard label="Concepts awaiting review" value={stats.concepts} />
        <StatCard label="Flagged (duplicate / low quality)" value={stats.flagged} />
      </div>

      {latestRun && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Last extraction run
              <Badge variant={latestRun.status === "completed" ? "default" : "secondary"}>{latestRun.status}</Badge>
            </CardTitle>
            <CardDescription>
              {latestRun.processed_chunks}/{latestRun.total_chunks} chunks · {latestRun.questions_extracted} questions ·{" "}
              {latestRun.concepts_extracted} concepts · {latestRun.duplicates_detected} duplicates ·{" "}
              {latestRun.invalid_items} discarded {latestRun.model ? `· ${latestRun.model}` : ""}
            </CardDescription>
          </CardHeader>
          {latestRun.error_message && (
            <CardContent className="pt-0 text-sm text-destructive flex gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              {latestRun.error_message}
            </CardContent>
          )}
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Origin</span>
        <Select value={originFilter} onValueChange={(v) => setOriginFilter(v as typeof originFilter)}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="source">Source</SelectItem>
            <SelectItem value="generated">Generated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="questions">
        <TabsList>
          <TabsTrigger value="questions">Questions ({visibleQuestions.length})</TabsTrigger>
          <TabsTrigger value="concepts">Concepts ({concepts.length})</TabsTrigger>
          <TabsTrigger value="generate-questions">Generate Questions</TabsTrigger>
          <TabsTrigger value="generate-article">Generate Article</TabsTrigger>
          <TabsTrigger value="ai-questions">AI Questions ({visibleGeneratedQuestions.length})</TabsTrigger>
          <TabsTrigger value="article-drafts">Article Drafts ({articles.length})</TabsTrigger>
          <TabsTrigger value="knowledge-qa">Knowledge QA</TabsTrigger>
          <TabsTrigger value="publication">Publication</TabsTrigger>
        </TabsList>


        <TabsContent value="questions" className="space-y-4 mt-4">
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && !visibleQuestions.length && (
            <p className="text-sm text-muted-foreground">Nothing awaiting review. Run extraction on a corpus document.</p>
          )}
          {visibleQuestions.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              onSave={saveQuestion}
              onDecide={decideQuestion}
              toast={toast}
            />
          ))}
        </TabsContent>

        <TabsContent value="concepts" className="space-y-4 mt-4">
          {!loading && !concepts.length && <p className="text-sm text-muted-foreground">No concepts awaiting review.</p>}
          {concepts.map((concept) => (
            <ConceptCard key={concept.id} concept={concept} onSave={saveConcept} onDecide={decideConcept} toast={toast} />
          ))}
        </TabsContent>

        <TabsContent value="generate-questions" className="space-y-4 mt-4">
          <GenerateQuestionsPanel busy={generationBusy} onGenerate={generateQuestions} />
          <GenerationRunsList runs={generationRuns} />
        </TabsContent>

        <TabsContent value="generate-article" className="space-y-4 mt-4">
          <GenerateArticlePanel busy={generationBusy} onGenerate={generateArticle} />
          <GenerationRunsList runs={generationRuns} />
        </TabsContent>

        <TabsContent value="ai-questions" className="space-y-4 mt-4">
          {generationLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!generationLoading && !visibleGeneratedQuestions.length && (
            <p className="text-sm text-muted-foreground">
              No AI-derived questions yet. Generate some from approved knowledge.
            </p>
          )}
          {visibleGeneratedQuestions.map((question) => (
            <GeneratedQuestionCard key={question.id} question={question} onDecide={decideGeneratedQuestion} />
          ))}
        </TabsContent>

        <TabsContent value="article-drafts" className="space-y-4 mt-4">
          {!generationLoading && !articles.length && (
            <p className="text-sm text-muted-foreground">No article drafts awaiting review.</p>
          )}
          {articles.map((article) => (
            <GeneratedArticleCard
              key={article.id}
              article={article}
              onDecide={decideArticle}
              onRegenerate={regenerateArticle}
            />
          ))}
        </TabsContent>

        <TabsContent value="knowledge-qa" className="space-y-4 mt-4">
          <KnowledgeQADashboard />
        </TabsContent>

        <TabsContent value="publication" className="space-y-4 mt-4">
          <KnowledgePublicationPanel />
        </TabsContent>
      </Tabs>

    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-3xl font-bold">{value}</p>
        <p className="text-sm text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}

type Toast = ReturnType<typeof useToast>["toast"];

function QuestionCard({
  question,
  onSave,
  onDecide,
  toast,
}: {
  question: ReviewQuestion;
  onSave: (id: string, patch: Partial<ReviewQuestion>) => Promise<void>;
  onDecide: (id: string, decision: "approve" | "reject" | "duplicate", duplicateOfId?: string | null) => Promise<void>;
  toast: Toast;
}) {
  const [text, setText] = useState(question.question_text);
  const [answer, setAnswer] = useState(question.correct_answer ?? "");
  const [solution, setSolution] = useState(question.solution_markdown ?? "");
  const [saving, setSaving] = useState(false);

  const source = question.knowledge_question_sources?.[0];
  const dirty =
    text !== question.question_text ||
    answer !== (question.correct_answer ?? "") ||
    solution !== (question.solution_markdown ?? "");

  const act = async (fn: () => Promise<void>, successTitle: string) => {
    setSaving(true);
    try {
      await fn();
      toast({ title: successTitle });
    } catch (err) {
      toast({ title: "Action failed", description: err instanceof Error ? err.message : "", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{question.question_type}</Badge>
          <Badge variant={QUALITY_TONE(question.quality_score)}>
            quality {question.quality_score?.toFixed(2) ?? "—"}
          </Badge>
          {question.difficulty && <Badge variant="secondary">{question.difficulty}</Badge>}
          {question.exam_year && <Badge variant="secondary">{question.exam_year}</Badge>}
          <Badge variant="outline">{question.origin}</Badge>
          {question.duplicate_of_id && (
            <Badge variant="destructive" className="gap-1">
              <Copy className="h-3 w-3" /> possible duplicate
            </Badge>
          )}
          {!question.correct_answer && <Badge variant="destructive">answer missing in source</Badge>}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">Question</label>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} />
        </div>

        {question.options_json && (
          <div className="grid gap-1 sm:grid-cols-2">
            {Object.entries(question.options_json).map(([key, value]) => (
              <div key={key} className="text-sm rounded-md border border-border px-3 py-2">
                <span className="font-semibold mr-2">{key}.</span>
                {value}
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Correct answer</label>
            <Input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Not stated in source" />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Solution</label>
            <Textarea value={solution} onChange={(e) => setSolution(e.target.value)} rows={2} placeholder="Not stated in source" />
          </div>
        </div>

        <Separator />

        <div className="rounded-md bg-muted/50 p-3 text-xs space-y-1">
          <p className="font-medium text-muted-foreground">
            Source · page {source?.page_number ?? "—"} · confidence{" "}
            {source?.extraction_confidence != null ? Number(source.extraction_confidence).toFixed(2) : "—"}
          </p>
          <p className="whitespace-pre-wrap text-muted-foreground">{source?.source_excerpt ?? "No excerpt stored."}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!dirty || saving}
            onClick={() =>
              act(
                () =>
                  onSave(question.id, {
                    question_text: text,
                    correct_answer: answer || null,
                    solution_markdown: solution || null,
                  }),
                "Edits saved",
              )
            }
          >
            Save edits
          </Button>
          <Button size="sm" disabled={saving} onClick={() => act(() => onDecide(question.id, "approve"), "Approved")}>
            <Check className="h-4 w-4 mr-1" /> Approve
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={saving}
            onClick={() => act(() => onDecide(question.id, "duplicate", question.duplicate_of_id), "Marked duplicate")}
          >
            <Copy className="h-4 w-4 mr-1" /> Duplicate
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={saving}
            onClick={() => act(() => onDecide(question.id, "reject"), "Rejected")}
          >
            <X className="h-4 w-4 mr-1" /> Reject
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ConceptCard({
  concept,
  onSave,
  onDecide,
  toast,
}: {
  concept: ReviewConcept;
  onSave: (id: string, patch: Partial<ReviewConcept>) => Promise<void>;
  onDecide: (id: string, decision: "approve" | "reject") => Promise<void>;
  toast: Toast;
}) {
  const [name, setName] = useState(concept.name);
  const [description, setDescription] = useState(concept.description_markdown ?? "");
  const [latex, setLatex] = useState(concept.latex ?? "");
  const [saving, setSaving] = useState(false);

  const dirty =
    name !== concept.name || description !== (concept.description_markdown ?? "") || latex !== (concept.latex ?? "");

  const act = async (fn: () => Promise<void>, successTitle: string) => {
    setSaving(true);
    try {
      await fn();
      toast({ title: successTitle });
    } catch (err) {
      toast({ title: "Action failed", description: err instanceof Error ? err.message : "", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{concept.kind}</Badge>
          {concept.subject && <Badge variant="secondary">{concept.subject}</Badge>}
          <Badge variant="secondary">page {concept.source_page ?? "—"}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Description" />
        <Input value={latex} onChange={(e) => setLatex(e.target.value)} placeholder="LaTeX (formulas)" className="font-mono text-sm" />

        <div className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground whitespace-pre-wrap">
          {concept.source_excerpt ?? "No excerpt stored."}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!dirty || saving}
            onClick={() =>
              act(
                () => onSave(concept.id, { name, description_markdown: description || null, latex: latex || null }),
                "Edits saved",
              )
            }
          >
            Save edits
          </Button>
          <Button size="sm" disabled={saving} onClick={() => act(() => onDecide(concept.id, "approve"), "Approved")}>
            <Check className="h-4 w-4 mr-1" /> Approve
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={saving}
            onClick={() => act(() => onDecide(concept.id, "reject"), "Rejected")}
          >
            <X className="h-4 w-4 mr-1" /> Reject
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
