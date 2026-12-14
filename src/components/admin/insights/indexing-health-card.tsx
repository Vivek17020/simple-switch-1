import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ExternalLink, Loader2, RefreshCw, ShieldCheck } from "lucide-react";

export type IndexRow = {
  url: string;
  state: string;
  coverage_state?: string | null;
  user_canonical?: string | null;
  google_canonical?: string | null;
  checked_at?: string;
};

export type IndexingPayload = {
  counts?: Record<string, number>;
  totalChecked?: number;
  totalPublished?: number;
  remaining?: number;
  inspected?: number;
  inspectError?: string | null;
  rows?: IndexRow[];
};

const STATE_LABEL: Record<string, string> = {
  INDEXED: "Indexed",
  CRAWLED_NOT_INDEXED: "Crawled, not indexed",
  DISCOVERED_NOT_INDEXED: "Discovered, not indexed",
  CANONICAL_PROBLEM: "Canonical conflict",
  EXCLUDED: "Excluded",
  UNKNOWN: "Unknown",
};

const STATE_TONE: Record<string, string> = {
  INDEXED: "text-emerald-600",
  CRAWLED_NOT_INDEXED: "text-destructive",
  DISCOVERED_NOT_INDEXED: "text-amber-600",
  CANONICAL_PROBLEM: "text-destructive",
  EXCLUDED: "text-muted-foreground",
  UNKNOWN: "text-muted-foreground",
};

const SEARCH_CONSOLE_INSPECT = "https://search.google.com/search-console/inspect?resource_id=";

export function IndexingHealthCard({
  data,
  loading,
  sampling,
  onSample,
  siteUrl,
}: {
  data?: IndexingPayload | null;
  loading?: boolean;
  sampling?: boolean;
  onSample: () => void;
  siteUrl?: string;
}) {
  const [openState, setOpenState] = useState<string | null>(null);
  const counts = data?.counts || {};
  const rows = data?.rows || [];
  const order = ["INDEXED", "CRAWLED_NOT_INDEXED", "DISCOVERED_NOT_INDEXED", "CANONICAL_PROBLEM", "EXCLUDED", "UNKNOWN"];

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" /> Indexing health</CardTitle>
          <CardDescription>
            {data?.totalChecked
              ? `${data.totalChecked} of ${data.totalPublished ?? '—'} published URLs inspected via Search Console`
              : 'No URLs inspected yet — run a sample to pull real indexing verdicts.'}
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={onSample} disabled={sampling}>
          {sampling ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          Inspect next batch
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {order.map((s) => <Skeleton key={s} className="h-20" />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {order.map((s) => (
              <button
                key={s}
                onClick={() => counts[s] ? setOpenState(s) : undefined}
                className="text-left p-3 border rounded-lg hover:bg-muted/50 transition-colors disabled:opacity-60"
                disabled={!counts[s]}
              >
                <div className={`text-2xl font-bold ${STATE_TONE[s]}`}>{counts[s] || 0}</div>
                <div className="text-xs text-muted-foreground mt-1">{STATE_LABEL[s]}</div>
              </button>
            ))}
          </div>
        )}

        {data?.inspectError && (
          <p className="text-xs text-destructive">Inspection stopped early: {data.inspectError}</p>
        )}
        {typeof data?.remaining === 'number' && data.remaining > 0 && (
          <p className="text-xs text-muted-foreground">
            {data.remaining} URLs never inspected. Inspection is throttled to 1 request/second and re-checks each URL at most once a day.
          </p>
        )}

        <Sheet open={!!openState} onOpenChange={(o) => !o && setOpenState(null)}>
          <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
            <SheetHeader>
              <SheetTitle>{openState ? STATE_LABEL[openState] : ''}</SheetTitle>
              <SheetDescription>URLs Google reported in this state.</SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-2">
              {rows.filter((r) => r.state === openState).slice(0, 200).map((r) => (
                <div key={r.url} className="p-3 border rounded-lg text-sm">
                  <a href={r.url} target="_blank" rel="noreferrer" className="text-primary inline-flex items-center gap-1 break-all">
                    {r.url} <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                  {r.coverage_state && (
                    <div className="text-xs text-muted-foreground mt-1">Coverage: {r.coverage_state}</div>
                  )}
                  {r.user_canonical && r.google_canonical && r.user_canonical !== r.google_canonical && (
                    <div className="text-xs text-destructive mt-1 break-all">
                      Your canonical: {r.user_canonical}<br />Google chose: {r.google_canonical}
                    </div>
                  )}
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="outline" className="text-xs">
                      {r.checked_at ? new Date(r.checked_at).toLocaleString() : 'not checked'}
                    </Badge>
                    {siteUrl && (
                      <a
                        className="text-xs text-primary inline-flex items-center gap-1"
                        href={`${SEARCH_CONSOLE_INSPECT}${encodeURIComponent(siteUrl)}&id=${encodeURIComponent(r.url)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open in Search Console <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
              {rows.filter((r) => r.state === openState).length === 0 && (
                <p className="text-sm text-muted-foreground">No URLs in this state.</p>
              )}
            </div>
          </SheetContent>
        </Sheet>

        <p className="text-xs text-muted-foreground">
          Requesting re-indexing is not part of the Search Console connector — use the Search Console link on a URL to request it there.
        </p>
      </CardContent>
    </Card>
  );
}