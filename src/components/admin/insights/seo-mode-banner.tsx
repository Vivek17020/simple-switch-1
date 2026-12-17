import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Compass, Gauge, MousePointerClick, TrendingDown, Sparkles, HelpCircle } from "lucide-react";
import type { ModeVerdict, SiteMode } from "@/lib/seo-diagnostics";

const MODE_META: Record<SiteMode, { label: string; icon: any; tone: string }> = {
  INDEXING: { label: "Indexing mode", icon: AlertTriangle, tone: "bg-destructive/10 text-destructive border-destructive/30" },
  DISCOVERY: { label: "Discovery mode", icon: Compass, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  RANKING: { label: "Ranking mode", icon: Gauge, tone: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30" },
  CTR: { label: "CTR mode", icon: MousePointerClick, tone: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/30" },
  DECAY: { label: "Decay mode", icon: TrendingDown, tone: "bg-destructive/10 text-destructive border-destructive/30" },
  GROWTH: { label: "Growth mode", icon: Sparkles, tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  INSUFFICIENT_DATA: { label: "Not enough data", icon: HelpCircle, tone: "bg-muted text-muted-foreground border-border" },
};

export function SeoModeBanner({ verdict, loading, windowLabel }: { verdict?: ModeVerdict | null; loading?: boolean; windowLabel: string }) {
  if (loading) {
    return (
      <Card><CardContent className="p-6 space-y-3">
        <Skeleton className="h-5 w-40" /><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-1/2" />
      </CardContent></Card>
    );
  }
  if (!verdict) return null;

  const meta = MODE_META[verdict.mode];
  const Icon = meta.icon;

  return (
    <Card className={`border ${meta.tone}`}>
      <CardContent className="p-6 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Icon className="h-5 w-5" />
          <span className="font-semibold">{meta.label}</span>
          <Badge variant="outline" className="text-xs">{windowLabel}</Badge>
        </div>

        <div>
          <h2 className="text-lg font-bold text-foreground">{verdict.headline}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            <span className="font-medium text-foreground">Biggest blocker: </span>{verdict.blocker}
          </p>
          <p className="text-sm mt-2">
            <span className="font-medium">Do this first: </span>{verdict.doThisFirst}
          </p>
          {verdict.insufficientReason && (
            <p className="text-xs text-muted-foreground mt-2">{verdict.insufficientReason}</p>
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {verdict.evidence.map((e, i) => (
            <span key={i} className="text-xs rounded-md border bg-background px-2 py-1">
              <span className="text-muted-foreground">{e.label}:</span> <span className="font-medium">{e.value}</span>
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}