import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  useKnowledgePublication,
  type PublicationConcept,
  type PublicationQuestion,
  type PublishResult,
} from "@/hooks/use-knowledge-publication";
import {
  isConceptEligibleForPublication,
  isQuestionEligibleForPublication,
} from "@/lib/knowledge-publication";
import { CheckCircle2, EyeOff, Globe, Loader2, RefreshCw } from "lucide-react";

type Kind = "question" | "concept";

function questionBlockReason(q: PublicationQuestion): string | null {
  if (q.origin === "student") return "student-origin content cannot be published";
  if (q.tenant_id !== null) return "tenant-scoped content cannot be published";
  if (q.language !== "en") return `language ${q.language} is not publishable`;
  if (q.verification_status !== "verified") return "not verified";
  if (q.duplicate_of_id) return "marked as duplicate";
  if (!q.question_text?.trim()) return "question text is empty";
  return null;
}

function conceptBlockReason(c: PublicationConcept): string | null {
  if (c.origin === "student") return "student-origin content cannot be published";
  if (c.tenant_id !== null) return "tenant-scoped content cannot be published";
  if (c.language !== "en") return `language ${c.language} is not publishable`;
  if (c.verification_status !== "verified") return "not verified";
  if (!c.name?.trim()) return "concept name is empty";
  if (!c.description_markdown?.trim() && !c.latex?.trim()) return "no description or formula (thin content)";
  if (!c.exam_category_id || !c.chapter_id) return "no exam/chapter path for a canonical URL";
  return null;
}

/** Admin publication controls. Eligibility shown here mirrors the server gate. */
export function KnowledgePublicationPanel() {
  const { toast } = useToast();
  const { questions, concepts, loading, busy, refresh, preview, publish, unpublish } = useKnowledgePublication();
  const [selected, setSelected] = useState<Record<Kind, Set<string>>>({
    question: new Set(),
    concept: new Set(),
  });
  const [lastReport, setLastReport] = useState<PublishResult | null>(null);

  const toggle = (kind: Kind, id: string) =>
    setSelected((prev) => {
      const next = new Set(prev[kind]);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...prev, [kind]: next };
    });

  const clear = (kind: Kind) => setSelected((prev) => ({ ...prev, [kind]: new Set<string>() }));

  const report = (result: PublishResult, verb: string) => {
    setLastReport(result);
    toast({
      title: `${verb}: ${result.succeeded} succeeded, ${result.skipped} skipped`,
      description: result.results.find((r) => !r.ok)?.reason,
      variant: result.succeeded === 0 ? "destructive" : undefined,
    });
  };

  const run = async (fn: () => Promise<PublishResult>, verb: string, kind: Kind) => {
    try {
      const result = await fn();
      report(result, verb);
      clear(kind);
    } catch (err) {
      toast({
        title: `${verb} failed`,
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const bulkPublish = async (kind: Kind) => {
    const ids = Array.from(selected[kind]);
    if (ids.length === 0) {
      toast({ title: "Select records first" });
      return;
    }
    try {
      const p = await preview(kind, ids);
      toast({
        title: `Preview: ${p.eligible_count} eligible, ${p.blocked_count} blocked`,
        description: p.blocked[0] ? `${p.blocked[0].reason}${p.blocked.length > 1 ? " (and more)" : ""}` : undefined,
      });
      if (p.eligible_count === 0) return;
      await run(() => publish(kind, p.eligible), "Bulk publish", kind);
    } catch (err) {
      toast({
        title: "Preview failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const stats = useMemo(
    () => ({
      questionsPublished: questions.filter((q) => q.status === "published" && q.is_indexable).length,
      conceptsPublished: concepts.filter((c) => c.status === "published" && c.is_published).length,
      questionsEligible: questions.filter((q) => !questionBlockReason(q) && q.status !== "published").length,
      conceptsEligible: concepts.filter((c) => !conceptBlockReason(c) && c.status !== "published").length,
    }),
    [questions, concepts],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
          <Badge variant="default">{stats.conceptsPublished} concepts live</Badge>
          <Badge variant="default">{stats.questionsPublished} questions live</Badge>
          <Badge variant="secondary">{stats.conceptsEligible} concepts ready</Badge>
          <Badge variant="secondary">{stats.questionsEligible} questions ready</Badge>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading || busy}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {lastReport && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Last run — {lastReport.action} {lastReport.kind}s
            </CardTitle>
            <CardDescription>
              requested {lastReport.requested} · published/updated {lastReport.succeeded} · skipped {lastReport.skipped}
            </CardDescription>
          </CardHeader>
          {lastReport.results.some((r) => !r.ok) && (
            <CardContent className="space-y-1 pt-0 text-xs text-destructive">
              {lastReport.results
                .filter((r) => !r.ok)
                .slice(0, 10)
                .map((r) => (
                  <p key={r.id}>
                    {r.id.slice(0, 8)} — {r.reason}
                  </p>
                ))}
            </CardContent>
          )}
        </Card>
      )}

      <Tabs defaultValue="concepts">
        <TabsList>
          <TabsTrigger value="concepts">Concepts ({concepts.length})</TabsTrigger>
          <TabsTrigger value="questions">Questions ({questions.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="concepts" className="mt-4 space-y-3">
          <BulkBar
            count={selected.concept.size}
            busy={busy}
            onPublish={() => bulkPublish("concept")}
            onUnpublish={() => run(() => unpublish("concept", Array.from(selected.concept)), "Unpublish", "concept")}
            onClear={() => clear("concept")}
          />
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && concepts.length === 0 && (
            <p className="text-sm text-muted-foreground">No approved concepts yet.</p>
          )}
          {concepts.map((concept) => {
            const blocked = conceptBlockReason(concept);
            const live = concept.status === "published" && concept.is_published;
            return (
              <RecordRow
                key={concept.id}
                title={concept.name}
                subtitle={[concept.kind, concept.subject].filter(Boolean).join(" · ")}
                status={concept.status}
                verification={concept.verification_status}
                live={live}
                blocked={blocked}
                eligible={isConceptEligibleForPublication({
                  id: concept.id,
                  slug: concept.slug,
                  name: concept.name,
                  status: concept.status,
                  verification_status: concept.verification_status,
                  origin: concept.origin,
                  language: concept.language,
                  tenant_id: concept.tenant_id,
                  is_published: concept.is_published,
                  description_markdown: concept.description_markdown,
                  latex: concept.latex,
                })}
                checked={selected.concept.has(concept.id)}
                onCheck={() => toggle("concept", concept.id)}
                busy={busy}
                onPublish={() =>
                  run(() => publish("concept", [concept.id], concept.updated_at), "Publish", "concept")
                }
                onUnpublish={() => run(() => unpublish("concept", [concept.id]), "Unpublish", "concept")}
              />
            );
          })}
        </TabsContent>

        <TabsContent value="questions" className="mt-4 space-y-3">
          <BulkBar
            count={selected.question.size}
            busy={busy}
            onPublish={() => bulkPublish("question")}
            onUnpublish={() => run(() => unpublish("question", Array.from(selected.question)), "Unpublish", "question")}
            onClear={() => clear("question")}
          />
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && questions.length === 0 && (
            <p className="text-sm text-muted-foreground">No approved questions yet.</p>
          )}
          {questions.map((question) => {
            const blocked = questionBlockReason(question);
            const live = question.status === "published" && question.is_indexable;
            return (
              <RecordRow
                key={question.id}
                title={question.question_text.slice(0, 140)}
                subtitle={question.subject ?? ""}
                status={question.status}
                verification={question.verification_status}
                live={live}
                blocked={blocked}
                eligible={isQuestionEligibleForPublication({
                  id: question.id,
                  slug: question.slug,
                  status: question.status,
                  verification_status: question.verification_status,
                  origin: question.origin,
                  language: question.language,
                  tenant_id: question.tenant_id,
                  is_indexable: question.is_indexable,
                  question_text: question.question_text,
                  duplicate_of_id: question.duplicate_of_id,
                })}
                canonical={question.canonical_url}
                checked={selected.question.has(question.id)}
                onCheck={() => toggle("question", question.id)}
                busy={busy}
                onPublish={() =>
                  run(() => publish("question", [question.id], question.updated_at), "Publish", "question")
                }
                onUnpublish={() => run(() => unpublish("question", [question.id]), "Unpublish", "question")}
              />
            );
          })}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function BulkBar({
  count,
  busy,
  onPublish,
  onUnpublish,
  onClear,
}: {
  count: number;
  busy: boolean;
  onPublish: () => void;
  onUnpublish: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
      <span className="text-sm text-muted-foreground">{count} selected</span>
      <Button size="sm" disabled={busy || count === 0} onClick={onPublish}>
        {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Globe className="mr-1 h-4 w-4" />}
        Bulk publish
      </Button>
      <Button size="sm" variant="secondary" disabled={busy || count === 0} onClick={onUnpublish}>
        <EyeOff className="mr-1 h-4 w-4" /> Bulk unpublish
      </Button>
      <Button size="sm" variant="ghost" disabled={count === 0} onClick={onClear}>
        Clear
      </Button>
    </div>
  );
}

function RecordRow({
  title,
  subtitle,
  status,
  verification,
  live,
  blocked,
  eligible,
  canonical,
  checked,
  onCheck,
  busy,
  onPublish,
  onUnpublish,
}: {
  title: string;
  subtitle: string;
  status: string;
  verification: string;
  live: boolean;
  blocked: string | null;
  eligible: boolean;
  canonical?: string | null;
  checked: boolean;
  onCheck: () => void;
  busy: boolean;
  onPublish: () => void;
  onUnpublish: () => void;
}) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-start gap-3 py-4">
        <Checkbox checked={checked} onCheckedChange={onCheck} className="mt-1" aria-label="Select record" />
        <div className="min-w-[240px] flex-1 space-y-1">
          <p className="font-medium leading-snug">{title}</p>
          {subtitle && <p className="text-xs uppercase tracking-wide text-muted-foreground">{subtitle}</p>}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <Badge variant="outline">{status}</Badge>
            <Badge variant={verification === "verified" ? "default" : "destructive"}>{verification}</Badge>
            {live ? (
              <Badge variant="default" className="gap-1">
                <CheckCircle2 className="h-3 w-3" /> live
              </Badge>
            ) : (
              <Badge variant="secondary">not published</Badge>
            )}
            {blocked ? (
              <Badge variant="destructive">blocked: {blocked}</Badge>
            ) : (
              !live && eligible && <Badge variant="secondary">eligible</Badge>
            )}
          </div>
          {canonical && <p className="break-all pt-1 text-xs text-muted-foreground">{canonical}</p>}
        </div>
        <div className="flex gap-2">
          <Button size="sm" disabled={busy || !!blocked || live} onClick={onPublish}>
            <Globe className="mr-1 h-4 w-4" /> Publish
          </Button>
          <Button size="sm" variant="secondary" disabled={busy || !live} onClick={onUnpublish}>
            <EyeOff className="mr-1 h-4 w-4" /> Unpublish
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default KnowledgePublicationPanel;
