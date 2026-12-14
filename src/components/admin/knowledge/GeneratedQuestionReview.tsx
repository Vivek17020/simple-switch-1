import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { readinessBlockers } from "@/lib/knowledge-qa";
import type { QaQueueItem, QaQuestionRow } from "@/hooks/use-knowledge-qa";
import { ProvenanceViewer } from "./ProvenanceViewer";
import { QaCheckResults } from "./QaCheckResults";
import { QaChecklist } from "./QaChecklist";
import { RevisionHistory } from "./RevisionHistory";
import { PublicationReadinessBadge } from "./PublicationReadinessBadge";

type Qa = ReturnType<typeof import("@/hooks/use-knowledge-qa").useKnowledgeQa>;

interface Props {
  item: QaQueueItem;
  qaApi: Qa;
}

export function GeneratedQuestionReview({ item, qaApi }: Props) {
  const q = item.question as QaQuestionRow;
  const [draft, setDraft] = useState({
    question_text: q.question_text,
    correct_answer: q.correct_answer ?? "",
    solution_markdown: q.solution_markdown ?? "",
    difficulty: q.difficulty ?? "",
  });
  const { toast } = useToast();
  const blockers = readinessBlockers(item.qa, {
    status: item.status,
    verification_status: item.verificationStatus,
  });

  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      toast({ title: ok });
    } catch (e) {
      toast({ title: "Action failed", description: (e as Error).message, variant: "destructive" });
    }
  };

  const options = (q.options_json ?? {}) as Record<string, string>;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex flex-wrap items-center gap-2">
          <Badge variant="secondary">AI DERIVED</Badge>
          <Badge variant="outline">{q.status}</Badge>
          <Badge variant="outline">{q.verification_status}</Badge>
          <PublicationReadinessBadge publicationStatus={item.publicationStatus} blockers={blockers} />
          {q.duplicate_warning && <Badge variant="destructive">duplicate warning</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <Label>Question</Label>
          <Textarea
            rows={3}
            value={draft.question_text}
            onChange={(e) => setDraft({ ...draft, question_text: e.target.value })}
          />
        </div>

        {Object.keys(options).length > 0 && (
          <ul className="text-sm space-y-1">
            {Object.entries(options).map(([k, v]) => (
              <li key={k}>
                <span className="font-medium">{k}.</span> {v}
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>Correct answer</Label>
            <Input
              value={draft.correct_answer}
              onChange={(e) => setDraft({ ...draft, correct_answer: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Difficulty</Label>
            <Input value={draft.difficulty} onChange={(e) => setDraft({ ...draft, difficulty: e.target.value })} />
          </div>
        </div>

        <div className="space-y-1">
          <Label>Explanation</Label>
          <Textarea
            rows={4}
            value={draft.solution_markdown}
            onChange={(e) => setDraft({ ...draft, solution_markdown: e.target.value })}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={qaApi.busy}
            onClick={() =>
              run(
                () =>
                  qaApi.saveQuestion(q.id, {
                    ...draft,
                    difficulty: draft.difficulty || null,
                    correct_answer: draft.correct_answer || null,
                    solution_markdown: draft.solution_markdown || null,
                  }),
                "Edit saved and recorded in revision history",
              )
            }
          >
            Save edit
          </Button>
          <Button
            size="sm"
            disabled={qaApi.busy}
            onClick={() => run(() => qaApi.decide("generated_question", q.id, "approve"), "Approved and verified")}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={qaApi.busy}
            onClick={() => run(() => qaApi.decide("generated_question", q.id, "reject"), "Rejected")}
          >
            Reject
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={qaApi.busy}
            onClick={() => run(() => qaApi.decide("generated_question", q.id, "duplicate"), "Marked duplicate")}
          >
            Mark duplicate
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={qaApi.busy}
            onClick={() =>
              run(() => qaApi.decide("generated_question", q.id, "request_review"), "Sent back for review")
            }
          >
            Request review
          </Button>
          {item.publicationStatus === "ready" ? (
            <Button size="sm" variant="outline" onClick={() => run(() => qaApi.unsetReady(item), "Readiness cleared")}>
              Clear publication ready
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={blockers.length > 0}
              onClick={() => run(() => qaApi.setReady(item), "Marked publication ready (not published)")}
            >
              Mark publication ready
            </Button>
          )}
        </div>

        <Separator />
        <QaCheckResults qa={item.qa} />
        <Separator />
        <div>
          <h4 className="text-sm font-medium mb-2">Provenance</h4>
          <ProvenanceViewer sources={q.knowledge_generated_question_sources ?? []} />
        </div>
        <Separator />
        <QaChecklist
          contentType="generated_question"
          contentId={q.id}
          loadQaReview={qaApi.loadQaReview}
          saveQaReview={qaApi.saveQaReview}
        />
        <Separator />
        <div>
          <h4 className="text-sm font-medium mb-2">Revision history</h4>
          <RevisionHistory
            contentType="generated_question"
            contentId={q.id}
            loadRevisions={qaApi.loadRevisions}
          />
        </div>
      </CardContent>
    </Card>
  );
}
