import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Check, X, Loader2, Pencil, Sparkles } from "lucide-react";
import { toast } from "sonner";

export type SeoProposal = {
  proposalId: string;
  articleId: string;
  slug: string;
  title: string;
  fields: string[];
  previous: Record<string, any>;
  proposed: Record<string, any>;
  rationale: Record<string, string>;
  model: string;
};

const FIELD_LABEL: Record<string, string> = {
  meta_title: "Meta title",
  meta_description: "Meta description",
  seo_keywords: "SEO keywords",
  excerpt: "Excerpt",
};

function display(v: any): string {
  if (v == null) return "";
  if (Array.isArray(v)) return v.join(", ");
  return String(v);
}

export function SeoProposalCard({ proposal, onResolved }: { proposal: SeoProposal; onResolved?: () => void }) {
  const [status, setStatus] = useState<"pending" | "approved" | "discarded">("pending");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, any>>(proposal.proposed);

  const apply = async () => {
    setBusy(true);
    try {
      const overrides: Record<string, any> = {};
      if (editing) {
        for (const f of proposal.fields) {
          if (f === "seo_keywords") {
            overrides[f] = String(draft[f] || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
          } else {
            overrides[f] = draft[f];
          }
        }
      }
      const { data, error } = await supabase.functions.invoke("ai-article-seo-edit", {
        body: { action: "apply", proposalId: proposal.proposalId, overrides: editing ? overrides : undefined },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Republished — ${data?.stats?.remaining ?? "?"}/${data?.stats?.cap ?? 3} edits left today`);
      setStatus("approved");
      onResolved?.();
    } catch (e: any) {
      toast.error(e.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.functions.invoke("ai-article-seo-edit", {
        body: { action: "discard", proposalId: proposal.proposalId },
      });
      if (error) throw error;
      setStatus("discarded");
      onResolved?.();
    } catch (e: any) {
      toast.error(e.message || "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="not-prose my-3 rounded-xl border-2 border-primary/30 bg-background p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-primary flex-shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate">SEO proposal: {proposal.title}</p>
            <p className="text-xs text-muted-foreground truncate">/{proposal.slug}</p>
          </div>
        </div>
        {status === "pending" ? (
          <Badge variant="outline" className="text-xs">Awaiting approval</Badge>
        ) : status === "approved" ? (
          <Badge className="bg-emerald-600 text-xs">Republished</Badge>
        ) : (
          <Badge variant="secondary" className="text-xs">Discarded</Badge>
        )}
      </div>

      <div className="space-y-3">
        {proposal.fields.map((f) => (
          <div key={f} className="rounded-lg bg-muted/40 p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{FIELD_LABEL[f] || f}</span>
              {f === "meta_title" && (
                <span className="text-[10px] text-muted-foreground">{display(editing ? draft[f] : proposal.proposed[f]).length}/60</span>
              )}
              {f === "meta_description" && (
                <span className="text-[10px] text-muted-foreground">{display(editing ? draft[f] : proposal.proposed[f]).length}/160</span>
              )}
            </div>
            <div className="grid gap-1.5 text-sm">
              <div className="text-xs text-muted-foreground line-through opacity-70 whitespace-pre-wrap break-words">
                {display(proposal.previous[f]) || <em>(empty)</em>}
              </div>
              {editing && status === "pending" ? (
                f === "meta_description" || f === "excerpt" ? (
                  <Textarea
                    value={display(draft[f])}
                    onChange={(e) => setDraft({ ...draft, [f]: e.target.value })}
                    rows={2}
                    className="text-sm"
                  />
                ) : (
                  <Input
                    value={display(draft[f])}
                    onChange={(e) => setDraft({ ...draft, [f]: e.target.value })}
                    className="text-sm h-8"
                  />
                )
              ) : (
                <div className="text-foreground font-medium whitespace-pre-wrap break-words">
                  {display(proposal.proposed[f])}
                </div>
              )}
              {proposal.rationale?.[f] && (
                <p className="text-[11px] text-muted-foreground italic">↳ {proposal.rationale[f]}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {status === "pending" && (
        <div className="flex gap-2 mt-3">
          <Button size="sm" onClick={apply} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Approve &amp; republish
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditing((e) => !e)} disabled={busy} className="gap-1.5">
            <Pencil className="h-3.5 w-3.5" /> {editing ? "Cancel edit" : "Edit"}
          </Button>
          <Button size="sm" variant="ghost" onClick={discard} disabled={busy} className="gap-1.5 text-muted-foreground">
            <X className="h-3.5 w-3.5" /> Discard
          </Button>
        </div>
      )}
      <p className="text-[10px] text-muted-foreground mt-2">Model: {proposal.model} · Daily cap 3 · 90-min gap between edits</p>
    </div>
  );
}
