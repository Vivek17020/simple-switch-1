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
import type { QaArticleRow, QaQueueItem } from "@/hooks/use-knowledge-qa";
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

export function GeneratedArticleReview({ item, qaApi }: Props) {
  const a = item.article as QaArticleRow;
  const [draft, setDraft] = useState({
    title: a.title,
    excerpt: a.excerpt ?? "",
    content_markdown: a.content_markdown,
    seo_title: a.seo_title ?? "",
    seo_description: a.seo_description ?? "",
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

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex flex-wrap items-center gap-2">
          <Badge variant="secondary">AI DERIVED</Badge>
          <Badge variant="outline">DRAFT</Badge>
          <Badge variant="outline">{a.status}</Badge>
          <Badge variant="outline">{a.verification_status}</Badge>
          <PublicationReadinessBadge publicationStatus={item.publicationStatus} blockers={blockers} />
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <Label>Title</Label>
          <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label>Excerpt</Label>
          <Textarea rows={2} value={draft.excerpt} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label>Content (markdown)</Label>
          <Textarea
            rows={12}
            value={draft.content_markdown}
            onChange={(e) => setDraft({ ...draft, content_markdown: e.target.value })}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>SEO title</Label>
            <Input value={draft.seo_title} onChange={(e) => setDraft({ ...draft, seo_title: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>SEO description</Label>
            <Input
              value={draft.seo_description}
              onChange={(e) => setDraft({ ...draft, seo_description: e.target.value })}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={qaApi.busy}
            onClick={() =>
              run(
                () =>
                  qaApi.saveArticle(a.id, {
                    ...draft,
                    excerpt: draft.excerpt || null,
                    seo_title: draft.seo_title || null,
                    seo_description: draft.seo_description || null,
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
            onClick={() => run(() => qaApi.decide("article", a.id, "approve"), "Approved and verified")}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={qaApi.busy}
            onClick={() => run(() => qaApi.decide("article", a.id, "reject"), "Rejected")}
          >
            Reject
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={qaApi.busy}
            onClick={() => run(() => qaApi.decide("article", a.id, "duplicate"), "Marked duplicate")}
          >
            Mark duplicate
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={qaApi.busy}
            onClick={() => run(() => qaApi.decide("article", a.id, "request_review"), "Sent back for review")}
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
          <ProvenanceViewer sources={a.knowledge_article_sources ?? []} />
        </div>
        <Separator />
        <QaChecklist
          contentType="article"
          contentId={a.id}
          loadQaReview={qaApi.loadQaReview}
          saveQaReview={qaApi.saveQaReview}
        />
        <Separator />
        <div>
          <h4 className="text-sm font-medium mb-2">Revision history</h4>
          <RevisionHistory
            contentType="article"
            contentId={a.id}
            originalContent={a.original_generated_content}
            loadRevisions={qaApi.loadRevisions}
          />
        </div>
      </CardContent>
    </Card>
  );
}
