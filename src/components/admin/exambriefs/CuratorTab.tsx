import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertTriangle, Check, ExternalLink, Play, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

const HIGH_RISK_TABLES = ["exam_important_dates", "exam_facts"];

interface QueueRow {
  id: string;
  exam_id: string;
  slot_key: string;
  target_table: string;
  change_type: string;
  proposed: Record<string, any> | null;
  current_value: Record<string, any> | null;
  source_url: string | null;
  source_snippet: string | null;
  retrieved_at: string | null;
  review_note: string | null;
  created_at: string;
  exam?: { exam_name: string } | null;
}

export default function CuratorTab() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState("");

  const { data: queue = [], isLoading } = useQuery({
    queryKey: ["exam-review-queue"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_review_queue")
        .select("*, exam:exam_master(exam_name)")
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data || []) as unknown as QueueRow[];
    },
  });

  const { data: settings = [] } = useQuery({
    queryKey: ["exam-automation-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_automation_settings")
        .select("*, exam:exam_master(exam_name)")
        .order("created_at");
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const { data: jobs = [] } = useQuery({
    queryKey: ["exam-job-state"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exam_job_state").select("*").order("job_key");
      if (error) throw error;
      return (data || []) as any[];
    },
    refetchInterval: 30_000,
  });

  const { data: runs = [] } = useQuery({
    queryKey: ["exam-agent-runs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_agent_runs")
        .select("*, exam:exam_master(exam_name)")
        .order("created_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  // Pipeline health: if the scheduled watcher never actually reaches the sources,
  // cron still reports "succeeded", so surface the real last-contact time here.
  const { data: health } = useQuery({
    queryKey: ["exam-pipeline-health"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_sources")
        .select("name, last_checked_at, last_error")
        .eq("is_active", true)
        .order("last_checked_at", { ascending: false, nullsFirst: false });
      if (error) throw error;
      const rows = (data || []) as any[];
      const lastChecked = rows.find((r) => r.last_checked_at)?.last_checked_at ?? null;
      const ageHours = lastChecked
        ? (Date.now() - new Date(lastChecked).getTime()) / 3_600_000
        : null;
      return {
        lastChecked,
        ageHours,
        activeSources: rows.length,
        erroring: rows.filter((r) => r.last_error).length,
        stale: ageHours === null || ageHours > 24,
      };
    },
    refetchInterval: 60_000,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["exam-review-queue"] });
    queryClient.invalidateQueries({ queryKey: ["exam-agent-runs"] });
    queryClient.invalidateQueries({ queryKey: ["exam-job-state"] });
  };

  const decide = useMutation({
    mutationFn: async ({ action, ids }: { action: "approve" | "reject"; ids: string[] }) => {
      const { data, error } = await supabase.functions.invoke("exam-review-action", {
        body: { action, ids, note: note || null },
      });
      if (error) {
        const detail = await error.context?.text?.().catch(() => null);
        throw new Error(detail || error.message);
      }
      return data as { results: { id: string; ok: boolean; error?: string }[] };
    },
    onSuccess: (data, variables) => {
      const failed = (data?.results || []).filter((r) => !r.ok);
      if (failed.length) {
        toast.error(`${failed.length} item(s) failed: ${failed[0].error}`);
      } else {
        toast.success(`${variables.ids.length} item(s) ${variables.action}d`);
      }
      setSelected([]);
      setNote("");
      invalidateAll();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const runJob = useMutation({
    mutationFn: async (fn: "exam-source-watcher" | "exam-curator-agent") => {
      const { data, error } = await supabase.functions.invoke(fn, {
        body: fn === "exam-source-watcher" ? { limit: 5 } : {},
      });
      if (error) {
        const detail = await error.context?.text?.().catch(() => null);
        throw new Error(detail || error.message);
      }
      return data;
    },
    onSuccess: (data) => {
      toast.success(`Run finished: ${JSON.stringify(data)}`);
      invalidateAll();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const setMode = useMutation({
    mutationFn: async ({ id, mode }: { id: string; mode: string }) => {
      const { error } = await supabase
        .from("exam_automation_settings")
        .update({ automation_mode: mode })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Automation mode updated");
      queryClient.invalidateQueries({ queryKey: ["exam-automation-settings"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const resumeJob = useMutation({
    mutationFn: async (jobKey: string) => {
      const { error } = await supabase
        .from("exam_job_state")
        .update({ paused: false, pause_reason: null, paused_at: null, consecutive_failures: 0 })
        .eq("job_key", jobKey);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Job resumed");
      queryClient.invalidateQueries({ queryKey: ["exam-job-state"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const allSelected = queue.length > 0 && selected.length === queue.length;
  const pausedJobs = useMemo(() => jobs.filter((j) => j.paused), [jobs]);

  return (
    <div className="space-y-6">
      {pausedJobs.length > 0 && (
        <Card className="border-destructive">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <AlertTriangle className="h-4 w-4" /> Automation paused
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {pausedJobs.map((job) => (
              <div key={job.job_key} className="flex items-center justify-between gap-4 text-sm">
                <span>
                  <strong>{job.job_key}</strong> — {job.pause_reason || "paused"}
                </span>
                <Button size="sm" variant="outline" onClick={() => resumeJob.mutate(job.job_key)}>
                  Resume
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {health && (
        <Card className={health.stale ? "border-destructive" : undefined}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              {health.stale && <AlertTriangle className="h-4 w-4 text-destructive" />}
              Pipeline health
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              Last successful source check:{" "}
              <strong>
                {health.lastChecked
                  ? `${new Date(health.lastChecked).toLocaleString()} (${Math.round(
                      health.ageHours ?? 0
                    )}h ago)`
                  : "never"}
              </strong>
            </p>
            <p className="text-muted-foreground">
              {health.activeSources} active source(s), {health.erroring} reporting an error.
            </p>
            {health.stale && (
              <p className="text-destructive">
                The watcher has not reached any official source in over 24 hours. The scheduled job
                may be firing but failing to reach the function — check the edge function logs.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => runJob.mutate("exam-source-watcher")}
          disabled={runJob.isPending}
        >
          <RefreshCw className="mr-2 h-4 w-4" /> Check official sources now
        </Button>
        <Button onClick={() => runJob.mutate("exam-curator-agent")} disabled={runJob.isPending}>
          <Play className="mr-2 h-4 w-4" /> Run curator triage
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Autonomy per exam</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {settings.map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-4">
              <span className="text-sm">{row.exam?.exam_name ?? row.exam_id}</span>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{row.operating_mode}</Badge>
                <Select
                  value={row.automation_mode}
                  onValueChange={(mode) => setMode.mutate({ id: row.id, mode })}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="off">Off</SelectItem>
                    <SelectItem value="assisted">Assisted</SelectItem>
                    <SelectItem value="autonomous">Autonomous</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ))}
          {settings.length === 0 && (
            <p className="text-sm text-muted-foreground">No exams configured for automation yet.</p>
          )}
          <p className="pt-2 text-xs text-muted-foreground">
            Autonomous mode only ever applies link and formatting changes from official domains.
            Dates, fees, vacancies, eligibility and exam pattern always wait for a human.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Review queue {isLoading ? "" : `(${queue.length} pending)`}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Checkbox
              checked={allSelected}
              onCheckedChange={(checked) =>
                setSelected(checked ? queue.map((q) => q.id) : [])
              }
            />
            <span className="text-sm text-muted-foreground">Select all</span>
            <Button
              size="sm"
              disabled={!selected.length || decide.isPending}
              onClick={() => decide.mutate({ action: "approve", ids: selected })}
            >
              <Check className="mr-2 h-4 w-4" /> Approve ({selected.length})
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={!selected.length || decide.isPending}
              onClick={() => decide.mutate({ action: "reject", ids: selected })}
            >
              <X className="mr-2 h-4 w-4" /> Reject ({selected.length})
            </Button>
          </div>
          <Textarea
            placeholder="Optional reviewer note recorded with this decision"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
          />

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Exam</TableHead>
                <TableHead>Change</TableHead>
                <TableHead>Proposed</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Agent note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Checkbox
                      checked={selected.includes(item.id)}
                      onCheckedChange={(checked) =>
                        setSelected((prev) =>
                          checked ? [...prev, item.id] : prev.filter((id) => id !== item.id)
                        )
                      }
                    />
                  </TableCell>
                  <TableCell className="text-sm">{item.exam?.exam_name ?? "—"}</TableCell>
                  <TableCell className="space-y-1 text-xs">
                    <Badge variant={HIGH_RISK_TABLES.includes(item.target_table) ? "destructive" : "secondary"}>
                      {item.slot_key}
                    </Badge>
                    <div className="text-muted-foreground">{item.change_type}</div>
                  </TableCell>
                  <TableCell className="max-w-[280px] text-xs">
                    <pre className="whitespace-pre-wrap break-words font-mono text-[11px]">
                      {JSON.stringify(item.proposed, null, 1)}
                    </pre>
                  </TableCell>
                  <TableCell className="text-xs">
                    {item.source_url ? (
                      <a
                        className="inline-flex items-center gap-1 underline"
                        href={item.source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Source <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      "—"
                    )}
                    {item.source_snippet && (
                      <p className="mt-1 line-clamp-3 text-muted-foreground">{item.source_snippet}</p>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[220px] text-xs text-muted-foreground">
                    {item.review_note || "—"}
                  </TableCell>
                </TableRow>
              ))}
              {queue.length === 0 && !isLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">
                    Nothing waiting for review.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Recent agent activity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {runs.map((run) => (
            <div key={run.id} className="border-b pb-2 text-xs last:border-b-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={run.status === "error" ? "destructive" : "secondary"}>
                  {run.phase}
                </Badge>
                <span className="font-medium">{run.exam?.exam_name ?? run.job_key}</span>
                <span className="text-muted-foreground">
                  {new Date(run.created_at).toLocaleString()}
                </span>
                {run.action && <Badge variant="outline">{run.action}</Badge>}
                {run.confidence !== null && run.confidence !== undefined && (
                  <span className="text-muted-foreground">conf {run.confidence}</span>
                )}
              </div>
              <p className="mt-1 text-muted-foreground">{run.error || run.reason || "—"}</p>
            </div>
          ))}
          {runs.length === 0 && (
            <p className="text-sm text-muted-foreground">No agent runs recorded yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
