import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface Props {
  publicationStatus: string;
  blockers: string[];
}

/** Publication readiness is an internal admin state — it never publishes anything. */
export function PublicationReadinessBadge({ publicationStatus, blockers }: Props) {
  const ready = publicationStatus === "ready";
  const label = ready ? "PUBLICATION READY" : publicationStatus === "published" ? "PUBLISHED" : "NOT READY";

  const badge = (
    <Badge variant={ready ? "default" : "outline"} className="uppercase tracking-wide">
      {label}
    </Badge>
  );

  if (ready || blockers.length === 0) return badge;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span>{badge}</span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <ul className="list-disc pl-4 text-xs space-y-1">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
