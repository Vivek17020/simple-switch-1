import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { GenerationRunRow, QaQueueItem } from "@/hooks/use-knowledge-qa";
import { QaSignalBadges } from "./QaSignalBadges";

interface Props {
  runs: GenerationRunRow[];
  items: QaQueueItem[];
}

function sourcesOf(item: QaQueueItem) {
  return item.contentType === "article"
    ? item.article?.knowledge_article_sources ?? []
    : item.question?.knowledge_generated_question_sources ?? [];
}

export function GenerationRunDetails({ runs, items }: Props) {
  const [openRun, setOpenRun] = useState<GenerationRunRow | null>(null);

  if (!runs.length) return <p className="text-sm text-muted-foreground">No generation runs yet.</p>;

  const openItems = openRun ? items.filter((i) => i.generationRunId === openRun.id) : [];

  return (
    <div className="space-y-3">
      {runs.map((run) => {
        const runItems = items.filter((i) => i.generationRunId === run.id);
        const duplicates = runItems.filter((i) => i.status === "duplicate").length;
        const invalid = runItems.filter((i) => i.qa.errors.length > 0).length;
        const durationMs = run.completed_at
          ? new Date(run.completed_at).getTime() - new Date(run.started_at).getTime()
          : null;
        return (
          <Card key={run.id}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex flex-wrap items-center gap-2">
                {run.generation_type}
                <Badge variant={run.status === "completed" ? "default" : "outline"}>{run.status}</Badge>
                {run.model && <Badge variant="secondary">{run.model}</Badge>}
                <span className="text-xs font-normal text-muted-foreground">
                  {new Date(run.started_at).toLocaleString()}
                  {durationMs != null && ` · ${Math.round(durationMs / 1000)}s`}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => setOpenRun(run)}
                  disabled={!runItems.length}
                >
                  Details ({runItems.length})
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="text-muted-foreground">
                {run.subject ?? "—"} · {run.language} · {run.difficulty ?? "any difficulty"} ·{" "}
                {run.question_type ?? "—"}
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline">requested {run.requested_count}</Badge>
                <Badge variant="outline">generated {run.generated_count}</Badge>
                <Badge variant="outline">accepted {run.accepted_count}</Badge>
                <Badge variant="outline">rejected {run.rejected_count}</Badge>
                <Badge variant="outline">duplicates {run.duplicate_count}</Badge>
                <Badge variant="outline">in queue {runItems.length}</Badge>
                <Badge variant="outline">flagged duplicates {duplicates}</Badge>
                <Badge variant="outline">failing QA {invalid}</Badge>
                {run.prompt_tokens != null && (
                  <Badge variant="outline">
                    tokens {run.prompt_tokens}/{run.completion_tokens ?? 0}
                  </Badge>
                )}
              </div>
              {run.error_message && (
                <p className="text-sm text-destructive whitespace-pre-wrap">{run.error_message}</p>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={openRun !== null} onOpenChange={(o) => !o && setOpenRun(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Run detail — {openRun?.generation_type}</DialogTitle>
            <DialogDescription>
              Evaluator signals and provenance for the items this run produced. Read-only: nothing here
              approves, publishes or indexes content.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] pr-3">
            <div className="space-y-3">
              {openItems.map((item) => {
                const sources = sourcesOf(item);
                return (
                  <div key={`${item.contentType}:${item.id}`} className="rounded-md border p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {item.contentType === "article" ? "ARTICLE" : "QUESTION"}
                      </Badge>
                      <Badge variant="outline">{item.status}</Badge>
                      <Badge variant={item.qa.score >= 80 ? "default" : "outline"}>QA {item.qa.score}</Badge>
                      <QaSignalBadges
                        tier={item.qualityTier}
                        grounding={item.groundingScore}
                        confidence={item.generationConfidence}
                      />
                    </div>
                    <p className="text-sm">{item.title}</p>
                    {item.qaIssues.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {item.qaIssues.map((issue, idx) => (
                          <Badge
                            key={`${issue.code}-${idx}`}
                            variant={issue.severity === "warning" ? "outline" : "destructive"}
                            className="text-xs"
                          >
                            {issue.code}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {sources.length > 0 && (
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {sources.slice(0, 3).map((s) => (
                          <li key={s.id}>
                            doc {s.document_id?.slice(0, 8) ?? "—"} · page {s.page_number ?? "—"} ·{" "}
                            <span className="italic">{(s.source_excerpt ?? "").slice(0, 180)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
