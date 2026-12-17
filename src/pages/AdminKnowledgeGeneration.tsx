import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { RefreshCw } from "lucide-react";
import {
  GenerateArticlePanel,
  GenerateQuestionsPanel,
  GenerationRunsList,
} from "@/components/admin/knowledge-generation-panel";
import { useKnowledgeGeneration, type GenerationRun } from "@/hooks/use-knowledge-generation";

/**
 * Admin AI generation console. Everything produced here lands in the review
 * queue as needs_review / unverified and is never published or indexable.
 */
export default function AdminKnowledgeGeneration() {
  const { toast } = useToast();
  const {
    runs,
    loading,
    busy,
    refresh,
    generateQuestions,
    generateArticle,
    pollRun,
    retryRun,
  } = useKnowledgeGeneration();

  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const activeRun = useMemo(() => runs.find((r) => r.id === activeRunId) ?? null, [runs, activeRunId]);

  // Live progress comes from the run row in the database, never from client state.
  useEffect(() => {
    if (!activeRunId) return;
    const timer = setInterval(() => {
      pollRun(activeRunId).then((run) => {
        if (run && ["completed", "partial", "failed"].includes(run.status)) setActiveRunId(null);
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [activeRunId, pollRun]);

  const handleRetry = async (run: GenerationRun) => {
    try {
      await retryRun(run, {});
      setActiveRunId(run.id);
      toast({ title: "Retry started", description: `Resuming run ${run.id.slice(0, 8)}` });
    } catch (err) {
      toast({
        title: "Retry failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Knowledge Generation</h1>
          <p className="text-sm text-muted-foreground">
            Generate questions and article drafts from approved, verified knowledge. Everything created here goes to
            review — nothing is published or indexed.
          </p>
        </div>
        <Button variant="outline" onClick={refresh} disabled={loading}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </header>

      {activeRun && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              Run in progress
              <Badge variant="secondary">{activeRun.status}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            requested {activeRun.requested_count} · generated {activeRun.generated_count} · accepted{" "}
            {activeRun.accepted_count} · duplicates {activeRun.duplicate_count} · rejected {activeRun.rejected_count}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="questions">
        <TabsList>
          <TabsTrigger value="questions">Generate Questions</TabsTrigger>
          <TabsTrigger value="article">Generate Article</TabsTrigger>
        </TabsList>

        <TabsContent value="questions" className="space-y-4 mt-4">
          <GenerateQuestionsPanel
            busy={busy}
            onGenerate={async (input) => {
              const res = await generateQuestions(input);
              setActiveRunId(res.run_id);
              return res;
            }}
          />
        </TabsContent>

        <TabsContent value="article" className="space-y-4 mt-4">
          <GenerateArticlePanel
            busy={busy}
            onGenerate={async (input) => {
              const res = await generateArticle(input);
              setActiveRunId(res.run_id);
              return res;
            }}
          />
        </TabsContent>
      </Tabs>

      <GenerationRunsList runs={runs} onRetry={handleRetry} busy={busy} />
    </div>
  );
}
