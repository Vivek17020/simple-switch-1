import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { QaSourceRow } from "@/hooks/use-knowledge-qa";

interface Props {
  sources: QaSourceRow[];
}

/** Read-only view of where generated content came from. */
export function ProvenanceViewer({ sources }: Props) {
  if (!sources.length) {
    return (
      <p className="text-sm text-destructive">
        No provenance rows — insufficient source support.
      </p>
    );
  }

  return (
    <Accordion type="multiple" className="w-full">
      {sources.map((s, i) => (
        <AccordionItem key={s.id} value={s.id}>
          <AccordionTrigger className="text-sm">
            <span className="flex items-center gap-2">
              Source {i + 1}
              {s.page_number != null && <Badge variant="outline">p. {s.page_number}</Badge>}
              {s.relevance_score != null && (
                <Badge variant="secondary">relevance {s.relevance_score.toFixed(2)}</Badge>
              )}
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2 text-xs">
            <div className="text-muted-foreground">
              Document: {s.document_id ?? "—"} · Chunk: {s.chunk_id ?? "—"} · Concept: {s.concept_id ?? "—"}
            </div>
            <blockquote className="border-l-2 pl-3 whitespace-pre-wrap">
              {s.source_excerpt?.trim() || "No excerpt stored."}
            </blockquote>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
