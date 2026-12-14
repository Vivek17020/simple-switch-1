import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Check, X } from "lucide-react";
import type { QaResult } from "@/lib/knowledge-qa";

/** Deterministic structural checks — they say nothing about factual truth. */
export function QaCheckResults({ qa }: { qa: QaResult }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <Badge variant={qa.score >= 80 ? "default" : qa.score >= 60 ? "secondary" : "destructive"}>
          Structural QA score {qa.score}/100
        </Badge>
        {qa.insufficientSource && <Badge variant="destructive">Insufficient source support</Badge>}
      </div>
      <ul className="space-y-1 text-sm">
        {qa.checks.map((c) => (
          <li key={c.key} className="flex items-start gap-2">
            {c.severity === "pass" ? (
              <Check className="h-4 w-4 mt-0.5 text-muted-foreground" />
            ) : c.severity === "warn" ? (
              <AlertTriangle className="h-4 w-4 mt-0.5 text-muted-foreground" />
            ) : (
              <X className="h-4 w-4 mt-0.5 text-destructive" />
            )}
            <span className={c.severity === "error" ? "text-destructive" : undefined}>
              {c.label}
              {c.detail && <span className="block text-xs text-muted-foreground">{c.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
