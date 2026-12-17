import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarDays, ExternalLink } from "lucide-react";

export type PlanDay = {
  day: number;
  date: string;
  type: string;
  title: string;
  url?: string | null;
  action: string;
  reason: string;
  evidence?: string[];
  expectedImpact?: string;
  effort?: string;
  priority?: string;
  checkBackAt?: string;
};

const TYPE_LABEL: Record<string, string> = {
  UPDATE: "Update",
  NEW_ARTICLE: "New article",
  INTERNAL_LINKS: "Internal links",
  INDEXING: "Indexing",
  TECHNICAL: "Technical",
  MEASUREMENT: "Measure",
};

const PRIORITY_VARIANT: Record<string, "default" | "secondary" | "outline"> = {
  P0: "default",
  P1: "default",
  P2: "secondary",
  P3: "outline",
};

interface Props {
  plan: { summary?: string; days?: PlanDay[] } | null;
  mode?: string | null;
  generatedAt?: string | null;
  loading: boolean;
  onGenerate: () => void;
  disabled?: boolean;
}

export function GrowthPlanCard({ plan, mode, generatedAt, loading, onGenerate, disabled }: Props) {
  const days = plan?.days || [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" /> 14-day growth plan
          </CardTitle>
          <CardDescription>
            Day-by-day actions matched to the current site mode{mode ? ` (${mode.toLowerCase()})` : ""}. Every number
            comes from your Search Console data, not from the model.
            {generatedAt && (
              <span className="block mt-1">
                Last updated {new Date(generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
              </span>
            )}
          </CardDescription>
        </div>
        <Button size="sm" onClick={onGenerate} disabled={loading || disabled}>
          {loading ? "Building…" : days.length ? "Rebuild plan" : "Build plan"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <Skeleton className="h-64" />
        ) : !days.length ? (
          <p className="text-sm text-muted-foreground">
            No plan yet. Build one once Search Console data has loaded above.
          </p>
        ) : (
          <>
            {plan?.summary && <p className="text-sm text-muted-foreground">{plan.summary}</p>}
            <div className="space-y-2">
              {days.map((d, i) => (
                <div key={i} className="rounded-lg border p-3 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-muted-foreground">
                      Day {d.day} · {d.date}
                    </span>
                    <Badge variant="outline">{TYPE_LABEL[d.type] || d.type}</Badge>
                    {d.priority && <Badge variant={PRIORITY_VARIANT[d.priority] || "secondary"}>{d.priority}</Badge>}
                    {d.expectedImpact && <Badge variant="secondary">Impact {d.expectedImpact.toLowerCase()}</Badge>}
                    {d.effort && <Badge variant="outline">Effort {d.effort.toLowerCase()}</Badge>}
                  </div>
                  <p className="font-medium text-sm">{d.title}</p>
                  <p className="text-sm">{d.action}</p>
                  <p className="text-xs text-muted-foreground">{d.reason}</p>
                  {d.evidence?.length ? (
                    <ul className="text-xs text-muted-foreground list-disc pl-4">
                      {d.evidence.map((e, j) => (
                        <li key={j}>{e}</li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {d.url && (
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-primary inline-flex items-center gap-1"
                      >
                        Open page <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {d.checkBackAt && (
                      <span className="text-xs text-muted-foreground">Check back {d.checkBackAt}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
