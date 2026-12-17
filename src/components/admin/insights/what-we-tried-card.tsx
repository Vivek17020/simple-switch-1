import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const OUTCOME: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  WORKED: { label: "Worked", variant: "default" },
  NO_CHANGE: { label: "No change", variant: "secondary" },
  DECLINED: { label: "Declined", variant: "destructive" },
  INSUFFICIENT_DATA: { label: "Too little data", variant: "outline" },
};

function delta(before?: number | null, after?: number | null) {
  if (before === null || before === undefined || after === null || after === undefined) return "—";
  return `${Math.round(before)} → ${Math.round(after)}`;
}

export function WhatWeTriedCard() {
  const q = useQuery({
    queryKey: ["gsc", "implemented", "outcomes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gsc_implemented_recommendations")
        .select(
          "id, title, rec_type, url, implemented_at, created_at, measured_at, outcome, outcome_reason, before_clicks, after_clicks, before_position, after_position",
        )
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
    staleTime: 5 * 60 * 1000,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>What we tried</CardTitle>
        <CardDescription>
          Everything you marked as implemented, with the measured result 14 days later. Verdicts come from your own
          Search Console numbers.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <Skeleton className="h-48" />
        ) : q.error ? (
          <p className="text-sm text-destructive">Failed: {(q.error as Error).message}</p>
        ) : !q.data?.length ? (
          <p className="text-sm text-muted-foreground">Nothing marked as implemented yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>What</TableHead>
                  <TableHead>Done</TableHead>
                  <TableHead>Clicks</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {q.data.map((r: any) => {
                  const o = OUTCOME[r.outcome] || null;
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="max-w-[320px]">
                        <p className="text-sm font-medium truncate">{r.title || r.url || r.rec_type}</p>
                        {r.outcome_reason && (
                          <p className="text-xs text-muted-foreground">{r.outcome_reason}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {new Date(r.implemented_at || r.created_at).toLocaleDateString("en-IN")}
                      </TableCell>
                      <TableCell className="text-xs">{delta(r.before_clicks, r.after_clicks)}</TableCell>
                      <TableCell className="text-xs">{delta(r.before_position, r.after_position)}</TableCell>
                      <TableCell>
                        {o ? (
                          <Badge variant={o.variant}>{o.label}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">Measuring…</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
