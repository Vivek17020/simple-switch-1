import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { QaContentType, RevisionRow } from "@/hooks/use-knowledge-qa";

interface Props {
  contentType: QaContentType;
  contentId: string;
  originalContent?: string | null;
  loadRevisions: (contentType: QaContentType, contentId: string) => Promise<RevisionRow[]>;
}

function preview(value: unknown): string {
  if (value == null) return "—";
  const obj = value as Record<string, unknown>;
  const text = obj.question_text ?? obj.content_markdown ?? obj.title;
  if (typeof text === "string") return text.slice(0, 400);
  return JSON.stringify(value).slice(0, 400);
}

export function RevisionHistory({ contentType, contentId, originalContent, loadRevisions }: Props) {
  const [rows, setRows] = useState<RevisionRow[]>([]);

  useEffect(() => {
    let active = true;
    loadRevisions(contentType, contentId).then((r) => active && setRows(r));
    return () => {
      active = false;
    };
  }, [contentType, contentId, loadRevisions]);

  return (
    <div className="space-y-3 text-sm">
      {originalContent && (
        <div className="rounded-md border p-3">
          <Badge variant="secondary" className="mb-2">
            Original AI output
          </Badge>
          <p className="whitespace-pre-wrap text-xs text-muted-foreground">{originalContent.slice(0, 600)}</p>
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-muted-foreground">No admin edits recorded yet.</p>
      ) : (
        rows.map((r) => (
          <div key={r.id} className="rounded-md border p-3 space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline">Revision {r.revision_number}</Badge>
              <span className="text-xs text-muted-foreground">
                {new Date(r.created_at).toLocaleString()} · {r.changed_by ?? "unknown editor"}
              </span>
            </div>
            {r.change_reason && <p className="text-xs text-muted-foreground">{r.change_reason}</p>}
            <div className="grid gap-2 md:grid-cols-2 text-xs">
              <div>
                <div className="font-medium">Before</div>
                <p className="whitespace-pre-wrap text-muted-foreground">{preview(r.previous_content)}</p>
              </div>
              <div>
                <div className="font-medium">After</div>
                <p className="whitespace-pre-wrap text-muted-foreground">{preview(r.new_content)}</p>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
