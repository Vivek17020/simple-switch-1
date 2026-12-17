import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { useKnowledgeOps, type StageCount } from "@/hooks/use-knowledge-ops";

function CountRow({ rows }: { rows: StageCount[] }) {
  const visible = rows.filter((r) => r.count > 0);
  if (visible.length === 0) return <p className="text-sm text-muted-foreground">None</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {visible.map((r) => (
        <Badge key={r.key} variant="secondary" className="font-normal">
          {r.key.replace(/_/g, " ")}: <span className="ml-1 font-semibold">{r.count}</span>
        </Badge>
      ))}
    </div>
  );
}

/**
 * Operations view of the knowledge pipeline. Read-only: it surfaces stage
 * counters, stuck runs and integrity invariants so an operator can see the
 * health of ingestion → extraction → generation → review → publication.
 */
export function KnowledgeOpsPanel() {
  const { snapshot, loading, error, refresh } = useKnowledgeOps();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {snapshot ? `Snapshot taken ${new Date(snapshot.fetchedAt).toLocaleTimeString()}` : "Loading pipeline state…"}
        </p>
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <Card className="border-destructive/50">
          <CardContent className="py-4 text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      {snapshot && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Corpus documents</CardTitle>
              </CardHeader>
              <CardContent>
                <CountRow rows={snapshot.documents} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Extraction runs</CardTitle>
              </CardHeader>
              <CardContent>
                <CountRow rows={snapshot.extractionRuns} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Generation runs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <CountRow rows={snapshot.generationRuns} />
                {snapshot.staleRuns > 0 && (
                  <p className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-500">
                    <AlertTriangle className="h-4 w-4" />
                    {snapshot.staleRuns} run(s) in flight for over 30 minutes — retry or investigate.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Live on the public site</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                <p>
                  <span className="font-semibold">{snapshot.published.concepts}</span> concepts ·{" "}
                  <span className="font-semibold">{snapshot.published.questions}</span> questions ·{" "}
                  <span className="font-semibold">{snapshot.published.articles}</span> articles
                </p>
                <p className="mt-1 text-muted-foreground">
                  Publication is manual. Nothing here was published without an admin action.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Concepts by status</CardTitle>
              </CardHeader>
              <CardContent>
                <CountRow rows={snapshot.concepts} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Questions by status</CardTitle>
              </CardHeader>
              <CardContent>
                <CountRow rows={snapshot.questions} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Integrity invariants</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {snapshot.integrity.map((check) => (
                <div key={check.label} className="flex items-center justify-between gap-4 text-sm">
                  <span className="flex items-center gap-2">
                    {check.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-500" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                    )}
                    {check.label}
                  </span>
                  <Badge variant={check.ok ? "secondary" : "destructive"}>{check.count}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

export default KnowledgeOpsPanel;
