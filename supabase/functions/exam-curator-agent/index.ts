import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";
import { corsHeaders } from "../_shared/cors.ts";
import { PROMPT_VERSION, SYSTEM_PROMPT, TRIAGE_PROMPT } from "../_shared/curator-prompts.ts";
import { applyApprovedItem, currentCycleYear } from "../_shared/exam-approval.ts";

const JOB_KEY = "exam-curator-agent";
const LEASE_SECONDS = 300;
const BATCH_SIZE = 15;
const MODEL = "google/gemini-2.5-flash";

// Hard guardrail, independent of the model: only these targets may ever be
// auto-applied, and only for link/metadata style changes.
const AUTO_APPLY_TABLES = new Set(["exam_resources", "exam_hub_sections"]);
const OFFICIAL_DOMAIN = /(^|\.)(gov\.in|nic\.in)$/i;

function isAllowlisted(item: any): boolean {
  if (!AUTO_APPLY_TABLES.has(item.target_table)) return false;
  if (item.change_type === "delete") return false;
  if (item.proposed?.risk && item.proposed.risk !== "low") return false;
  const url = item.proposed?.url;
  if (item.target_table === "exam_resources") {
    if (!url) return false;
    try {
      if (!OFFICIAL_DOMAIN.test(new URL(url).hostname)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
  const apiKey = Deno.env.get("LOVABLE_API_KEY");

  const { data: state } = await supabase
    .from("exam_job_state")
    .select("paused, pause_reason")
    .eq("job_key", JOB_KEY)
    .maybeSingle();
  if (state?.paused) return json({ skipped: "paused", reason: state.pause_reason });

  const { data: leased } = await supabase.rpc("acquire_exam_job_lease", {
    _job_key: JOB_KEY,
    _lease_seconds: LEASE_SECONDS,
  });
  if (!leased) return json({ skipped: "locked" });

  const summary = { triaged: 0, auto_applied: 0, escalated: 0, rejected: 0 };

  try {
    if (!apiKey) throw new Error("LOVABLE_API_KEY is not configured");

    const { data: items, error } = await supabase
      .from("exam_review_queue")
      .select("*, exam:exam_master(id, exam_name)")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(BATCH_SIZE);
    if (error) throw error;
    if (!items?.length) return json({ ...summary, note: "nothing pending" });

    const examIds = [...new Set(items.map((i: any) => i.exam_id))];
    const { data: settingsRows } = await supabase
      .from("exam_automation_settings")
      .select("*")
      .in("exam_id", examIds);
    const settings = new Map((settingsRows || []).map((s: any) => [s.exam_id, s]));

    const payload = items.map((i: any) => ({
      id: i.id,
      exam: i.exam?.exam_name,
      target_table: i.target_table,
      slot_key: i.slot_key,
      change_type: i.change_type,
      proposed: i.proposed,
      current_value: i.current_value,
      source_url: i.source_url,
      snippet: i.source_snippet,
      retrieved_at: i.retrieved_at,
    }));

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `${TRIAGE_PROMPT}\n\nActive cycle year: ${currentCycleYear()}\nToday: ${new Date().toISOString().slice(0, 10)}\n\nCANDIDATES:\n${JSON.stringify(payload, null, 2)}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      if (response.status === 402 || response.status === 403) {
        await supabase
          .from("exam_job_state")
          .update({
            paused: true,
            pause_reason: `AI gateway ${response.status}: ${text.slice(0, 300)}`,
            paused_at: new Date().toISOString(),
          })
          .eq("job_key", JOB_KEY);
      }
      throw new Error(`AI gateway ${response.status}: ${text.slice(0, 300)}`);
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content ?? "";
    const parsed = safeJson(raw);
    const decisions: any[] = parsed?.decisions ?? [];
    const byId = new Map(decisions.map((d) => [d.id, d]));

    for (const item of items) {
      const decision = byId.get(item.id);
      summary.triaged++;
      const setting = settings.get(item.exam_id);
      const mode = setting?.automation_mode ?? "assisted";
      const threshold = Number(setting?.confidence_threshold ?? 0.9);
      const confidence = Number(decision?.confidence ?? 0);

      let action: "auto_apply" | "human_review" | "reject" = "human_review";
      let reason = decision?.reason ?? "No agent decision returned; escalated for human review.";

      if (decision?.decision === "reject") {
        action = "reject";
      } else if (
        decision?.decision === "auto_apply" &&
        mode === "autonomous" &&
        confidence >= threshold &&
        isAllowlisted(item)
      ) {
        action = "auto_apply";
      } else if (decision?.decision === "auto_apply") {
        reason = `Held for human review: ${
          mode !== "autonomous"
            ? `exam is in ${mode} mode`
            : !isAllowlisted(item)
              ? "change is outside the auto-approval allowlist"
              : `confidence ${confidence} below threshold ${threshold}`
        }. ${reason}`;
      }

      try {
        if (action === "reject") {
          await supabase
            .from("exam_review_queue")
            .update({ status: "rejected", reviewed_at: new Date().toISOString(), review_note: reason })
            .eq("id", item.id);
          summary.rejected++;
        } else if (action === "auto_apply") {
          const proposed = { ...item.proposed, ...(decision?.normalized ?? {}) };
          await applyApprovedItem(supabase, { ...item, proposed }, null);
          await supabase
            .from("exam_review_queue")
            .update({
              status: "auto_applied",
              reviewed_at: new Date().toISOString(),
              review_note: reason,
              proposed,
            })
            .eq("id", item.id);
          summary.auto_applied++;
        } else {
          await supabase
            .from("exam_review_queue")
            .update({ review_note: reason })
            .eq("id", item.id);
          summary.escalated++;
        }
      } catch (err) {
        // A failed write always degrades to human review; it never silently drops.
        const message = err instanceof Error ? err.message : String(err);
        action = "human_review";
        reason = `Automatic write blocked: ${message}`;
        summary.escalated++;
        await supabase.from("exam_review_queue").update({ review_note: reason }).eq("id", item.id);
      }

      await supabase.from("exam_agent_runs").insert({
        job_key: JOB_KEY,
        exam_id: item.exam_id,
        queue_item_id: item.id,
        phase: "triage",
        prompt_version: PROMPT_VERSION,
        verdict: decision?.decision ?? "none",
        confidence: decision?.confidence ?? null,
        action,
        reason,
        input_summary: { target_table: item.target_table, slot_key: item.slot_key, mode },
      });
    }

    return json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase.from("exam_agent_runs").insert({
      job_key: JOB_KEY,
      phase: "triage",
      prompt_version: PROMPT_VERSION,
      status: "error",
      error: message,
    });
    return json({ error: message, ...summary }, 500);
  } finally {
    await supabase.rpc("release_exam_job_lease", { _job_key: JOB_KEY, _result: summary });
  }
});

function safeJson(text: string): any {
  const cleaned = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start > -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
