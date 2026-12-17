import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshCw } from "lucide-react";
import { useKnowledgeQa } from "@/hooks/use-knowledge-qa";
import { GenerationRunDetails } from "./GenerationRunDetails";
import { KnowledgeReviewQueue } from "./KnowledgeReviewQueue";

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <CardHeader className="pb-1">
        <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="text-2xl font-semibold">{value}</CardContent>
    </Card>
  );
}

/** Admin-only Knowledge QA workspace. Nothing here publishes content. */
export function KnowledgeQADashboard() {
  const qaApi = useKnowledgeQa();
  const m = qaApi.metrics;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Review, quality assurance and publication readiness. Publication readiness is an internal state — no
          content is published or indexed.
        </p>
        <Button variant="outline" size="sm" onClick={qaApi.refresh} disabled={qaApi.loading}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-6">
        <Metric label="Pending review" value={m.pendingReview} />
        <Metric label="Approved" value={m.approved} />
        <Metric label="Rejected" value={m.rejected} />
        <Metric label="Duplicates" value={m.duplicates} />
        <Metric label="Publication ready" value={m.publicationReady} />
        <Metric label="Low QA score" value={m.lowQuality} />
        <Metric label="Needs verification" value={m.verificationRequired} />
        <Metric label="AI questions" value={m.questionsGenerated} />
        <Metric label="Article drafts" value={m.articlesGenerated} />
        <Metric label="Generation runs" value={m.runs} />
        <Metric
          label="Avg model quality"
          value={m.averageQuality == null ? "—" : m.averageQuality.toFixed(2)}
        />
        <Metric
          label="Avg grounding"
          value={m.averageGrounding == null ? "—" : m.averageGrounding.toFixed(2)}
        />
        <Metric label="Tier high" value={m.tierHigh} />
        <Metric label="Tier review" value={m.tierReview} />
        <Metric label="Tier low" value={m.tierLow} />
      </div>


      <Tabs defaultValue="queue">
        <TabsList>
          <TabsTrigger value="queue">Review queue</TabsTrigger>
          <TabsTrigger value="runs">Generation runs</TabsTrigger>
        </TabsList>
        <TabsContent value="queue" className="mt-4">
          <KnowledgeReviewQueue qaApi={qaApi} />
        </TabsContent>
        <TabsContent value="runs" className="mt-4">
          <GenerationRunDetails runs={qaApi.runs} items={qaApi.allItems} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
