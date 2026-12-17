import { Badge } from "@/components/ui/badge";

interface Props {
  tier: string | null;
  grounding: number | null;
  confidence: number | null;
}

const TIER_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  high: "default",
  review: "secondary",
  low: "destructive",
};

function pct(value: number | null) {
  if (value == null) return null;
  // Scores are stored 0-1 by the generators; tolerate 0-100 rows too.
  const normalized = value > 1 ? value : value * 100;
  return `${Math.round(normalized)}%`;
}

/** Read-only display of the deterministic evaluator's signals. Never editable. */
export function QaSignalBadges({ tier, grounding, confidence }: Props) {
  const g = pct(grounding);
  const c = pct(confidence);
  return (
    <>
      {tier && <Badge variant={TIER_VARIANT[tier] ?? "outline"}>tier {tier}</Badge>}
      {g && <Badge variant="outline">grounding {g}</Badge>}
      {c && <Badge variant="outline">confidence {c}</Badge>}
    </>
  );
}
