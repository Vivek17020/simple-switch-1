import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { ARTICLE_CHECKLIST, QUESTION_CHECKLIST } from "@/lib/knowledge-qa";
import type { QaContentType, QaReviewRow } from "@/hooks/use-knowledge-qa";

interface Props {
  contentType: QaContentType;
  contentId: string;
  loadQaReview: (contentType: QaContentType, contentId: string) => Promise<QaReviewRow | null>;
  saveQaReview: (
    contentType: QaContentType,
    contentId: string,
    checklist: Record<string, boolean>,
    notes: string,
    existingId?: string | null,
  ) => Promise<void>;
}

/** Reviewer aid only — checking every box never approves or publishes anything. */
export function QaChecklist({ contentType, contentId, loadQaReview, saveQaReview }: Props) {
  const items = contentType === "generated_question" ? QUESTION_CHECKLIST : ARTICLE_CHECKLIST;
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const [existingId, setExistingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let active = true;
    loadQaReview(contentType, contentId).then((row) => {
      if (!active) return;
      setChecked((row?.checklist as Record<string, boolean>) ?? {});
      setNotes(row?.reviewer_notes ?? "");
      setExistingId(row?.id ?? null);
    });
    return () => {
      active = false;
    };
  }, [contentType, contentId, loadQaReview]);

  const save = async () => {
    setSaving(true);
    try {
      await saveQaReview(contentType, contentId, checked, notes, existingId);
      toast({ title: "Review checklist saved" });
    } catch (e) {
      toast({ title: "Could not save checklist", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const done = items.filter((i) => checked[i]).length;

  return (
    <div className="space-y-3">
      <div className="text-sm text-muted-foreground">
        Reviewer checklist — {done}/{items.length} confirmed
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <label key={item} className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={Boolean(checked[item])}
              onCheckedChange={(v) => setChecked((prev) => ({ ...prev, [item]: v === true }))}
            />
            <span>{item}</span>
          </label>
        ))}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`notes-${contentId}`}>Reviewer notes</Label>
        <Textarea
          id={`notes-${contentId}`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Observations, corrections requested, source concerns…"
        />
      </div>
      <Button size="sm" onClick={save} disabled={saving}>
        {saving ? "Saving…" : "Save checklist"}
      </Button>
    </div>
  );
}
