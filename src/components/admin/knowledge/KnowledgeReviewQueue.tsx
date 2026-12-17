import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { readinessBlockers } from "@/lib/knowledge-qa";
import type { QaQueueItem } from "@/hooks/use-knowledge-qa";
import { DEFAULT_QA_FILTERS, type useKnowledgeQa } from "@/hooks/use-knowledge-qa";
import { GeneratedArticleReview } from "./GeneratedArticleReview";
import { GeneratedQuestionReview } from "./GeneratedQuestionReview";
import { PublicationReadinessBadge } from "./PublicationReadinessBadge";
import { QaSignalBadges } from "./QaSignalBadges";

type Qa = ReturnType<typeof useKnowledgeQa>;
type BulkAction = "approve" | "reject" | "duplicate" | "request_review" | "mark_ready";

const BULK_LABELS: Record<BulkAction, string> = {
  approve: "Approve",
  reject: "Reject",
  duplicate: "Mark duplicate",
  request_review: "Request review",
  mark_ready: "Mark publication ready",
};

export function KnowledgeReviewQueue({ qaApi }: { qaApi: Qa }) {
  const { items, filters, setFilters, facets, busy, loading } = qaApi;
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, setPending] = useState<BulkAction | null>(null);
  const { toast } = useToast();

  const key = (i: QaQueueItem) => `${i.contentType}:${i.id}`;
  const selectedItems = items.filter((i) => selected[key(i)]);

  const applyBulk = async () => {
    if (!pending) return;
    const failures = await qaApi.bulkAction(selectedItems, pending);
    setSelected({});
    setPending(null);
    toast({
      title: `${BULK_LABELS[pending]} applied to ${selectedItems.length - failures.length} item(s)`,
      description: failures.length ? failures.slice(0, 3).join(" · ") : "Nothing was published.",
      variant: failures.length ? "destructive" : "default",
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4 grid gap-3 md:grid-cols-4">
          <div className="space-y-1">
            <Label>Search</Label>
            <Input
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Title or question text"
            />
          </div>
          <FilterSelect
            label="Content type"
            value={filters.contentType}
            onChange={(v) => setFilters({ ...filters, contentType: v as typeof filters.contentType })}
            options={[
              ["all", "All"],
              ["generated_question", "Questions"],
              ["article", "Articles"],
            ]}
          />
          <FilterSelect
            label="Status"
            value={filters.status}
            onChange={(v) => setFilters({ ...filters, status: v })}
            options={[
              ["all", "All"],
              ["needs_review", "Needs review"],
              ["generated", "Generated"],
              ["approved", "Approved"],
              ["rejected", "Rejected"],
              ["duplicate", "Duplicate"],
            ]}
          />
          <FilterSelect
            label="Verification"
            value={filters.verificationStatus}
            onChange={(v) => setFilters({ ...filters, verificationStatus: v })}
            options={[
              ["all", "All"],
              ["unverified", "Unverified"],
              ["verified", "Verified"],
              ["failed", "Failed"],
            ]}
          />
          <FilterSelect
            label="Publication"
            value={filters.publicationStatus}
            onChange={(v) => setFilters({ ...filters, publicationStatus: v })}
            options={[
              ["all", "All"],
              ["not_ready", "Not ready"],
              ["ready", "Publication ready"],
            ]}
          />
          <FilterSelect
            label="Subject"
            value={filters.subject}
            onChange={(v) => setFilters({ ...filters, subject: v })}
            options={[["all", "All"], ...facets.subjects.map((s) => [s, s] as [string, string])]}
          />
          <FilterSelect
            label="Difficulty"
            value={filters.difficulty}
            onChange={(v) => setFilters({ ...filters, difficulty: v })}
            options={[["all", "All"], ...facets.difficulties.map((s) => [s, s] as [string, string])]}
          />
          <FilterSelect
            label="Language"
            value={filters.language}
            onChange={(v) => setFilters({ ...filters, language: v })}
            options={[["all", "All"], ...facets.languages.map((s) => [s, s] as [string, string])]}
          />
          <FilterSelect
            label="Generation run"
            value={filters.generationRunId}
            onChange={(v) => setFilters({ ...filters, generationRunId: v })}
            options={[
              ["all", "All"],
              ...facets.runs.map(
                (r) => [r.id, `${r.generation_type} · ${new Date(r.started_at).toLocaleDateString()}`] as [string, string],
              ),
            ]}
          />
          <div className="space-y-1">
            <Label>Min quality (0-100)</Label>
            <Input
              type="number"
              min={0}
              max={100}
              value={filters.minQuality}
              onChange={(e) => setFilters({ ...filters, minQuality: Number(e.target.value) || 0 })}
            />
          </div>
          <div className="space-y-1">
            <Label>Created after</Label>
            <Input
              type="date"
              value={filters.createdAfter}
              onChange={(e) => setFilters({ ...filters, createdAfter: e.target.value })}
            />
          </div>
          <div className="flex items-end">
            <Button variant="outline" size="sm" onClick={() => setFilters(DEFAULT_QA_FILTERS)}>
              Reset filters
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">
          {selectedItems.length} selected of {items.length}
        </span>
        {(Object.keys(BULK_LABELS) as BulkAction[]).map((action) => (
          <Button
            key={action}
            size="sm"
            variant="outline"
            disabled={!selectedItems.length || busy}
            onClick={() => setPending(action)}
          >
            {BULK_LABELS[action]}
          </Button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading queue…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No items match these filters.</p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const id = key(item);
            const blockers = readinessBlockers(item.qa, {
              status: item.status,
              verification_status: item.verificationStatus,
            });
            return (
              <div key={id} className="space-y-2">
                <Card>
                  <CardContent className="pt-4 flex items-start gap-3">
                    <Checkbox
                      checked={Boolean(selected[id])}
                      onCheckedChange={(v) => setSelected((prev) => ({ ...prev, [id]: v === true }))}
                    />
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">
                          {item.contentType === "article" ? "ARTICLE" : "QUESTION"}
                        </Badge>
                        <Badge variant="outline">{item.status}</Badge>
                        <Badge variant="outline">{item.verificationStatus}</Badge>
                        <Badge variant={item.qa.score >= 80 ? "default" : "outline"}>QA {item.qa.score}</Badge>
                        <QaSignalBadges
                          tier={item.qualityTier}
                          grounding={item.groundingScore}
                          confidence={item.generationConfidence}
                        />
                        <PublicationReadinessBadge
                          publicationStatus={item.publicationStatus}
                          blockers={blockers}
                        />
                        {item.qa.insufficientSource && (
                          <Badge variant="destructive">Insufficient source support</Badge>
                        )}
                      </div>
                      <p className="text-sm line-clamp-2">{item.title}</p>
                      <div className="text-xs text-muted-foreground">
                        {item.subject ?? "—"} · {item.language} · {new Date(item.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setOpenId(openId === id ? null : id)}>
                      {openId === id ? "Close" : "Review"}
                    </Button>
                  </CardContent>
                </Card>
                {openId === id &&
                  (item.contentType === "article" ? (
                    <GeneratedArticleReview item={item} qaApi={qaApi} />
                  ) : (
                    <GeneratedQuestionReview item={item} qaApi={qaApi} />
                  ))}
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending ? BULK_LABELS[pending] : ""} {selectedItems.length} item(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This updates internal review state only. Items become approved/verified or publication ready — they
              are NOT published, indexed, or exposed publicly.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={applyBulk}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
