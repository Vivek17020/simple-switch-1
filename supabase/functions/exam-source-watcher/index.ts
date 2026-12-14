import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";
import { corsHeaders } from "../_shared/cors.ts";
import {
  extractFromNoticeBoard,
  normalizeHtml,
  sha256,
  type ExtractedItem,
} from "../_shared/exam-extractors.ts";

const JOB_KEY = "exam-source-watcher";
const LEASE_SECONDS = 300;
const MAX_LIMIT = 10;
const FAILURE_PAUSE_THRESHOLD = 5;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  let body: { limit?: number } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const limit = Math.min(Math.max(Number(body.limit) || 5, 1), MAX_LIMIT);

  // Paused-state guard: the cron keeps firing regardless of job health.
  const { data: state } = await supabase
    .from("exam_job_state")
    .select("paused, pause_reason, consecutive_failures")
    .eq("job_key", JOB_KEY)
    .maybeSingle();

  if (state?.paused) {
    return json({ skipped: "paused", reason: state.pause_reason });
  }

  // Single-flight lease.
  const { data: leased, error: leaseError } = await supabase.rpc("acquire_exam_job_lease", {
    _job_key: JOB_KEY,
    _lease_seconds: LEASE_SECONDS,
  });
  if (leaseError) return json({ error: leaseError.message }, 500);
  if (!leased) return json({ skipped: "locked" });

  const summary = { checked: 0, changed: 0, queued: 0, errors: 0 };

  try {
    const nowIso = new Date().toISOString();
    const { data: sources, error } = await supabase
      .from("exam_sources")
      .select("*, exam:exam_master(id, exam_name, slug)")
      .eq("is_active", true)
      .order("priority", { ascending: false })
      .limit(limit * 3);
    if (error) throw error;

    const due = (sources || [])
      .filter((s: any) => {
        if (!s.last_checked_at) return true;
        const mins = (s.check_interval_minutes ?? 360) as number;
        return Date.now() - new Date(s.last_checked_at).getTime() >= mins * 60_000;
      })
      .slice(0, limit);

    for (const source of due) {
      summary.checked++;
      try {
        const res = await fetch(source.url, {
          headers: { "User-Agent": "ExamBriefsWatcher/1.0 (+https://www.thebulletinbriefs.in)" },
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const html = await res.text();
        const text = normalizeHtml(html, source.selector);
        const hash = await sha256(text);

        if (hash === source.last_hash) {
          await supabase
            .from("exam_sources")
            .update({ last_checked_at: nowIso, last_error: null })
            .eq("id", source.id);
          continue;
        }

        summary.changed++;
        const items = extractFromNoticeBoard(html, source.url, source.exam?.exam_name || "");
        const queued = await queueItems(supabase, source, items, nowIso);
        summary.queued += queued;

        await supabase
          .from("exam_sources")
          .update({
            last_hash: hash,
            last_checked_at: nowIso,
            last_changed_at: nowIso,
            last_error: null,
          })
          .eq("id", source.id);

        await supabase.from("exam_agent_runs").insert({
          job_key: JOB_KEY,
          exam_id: source.exam_id,
          phase: "watch",
          action: "queued",
          input_summary: { source: source.name, url: source.url, extracted: items.length },
          reason: `Source changed; ${queued} new review item(s).`,
        });
      } catch (err) {
        summary.errors++;
        const message = err instanceof Error ? err.message : String(err);
        await supabase
          .from("exam_sources")
          .update({ last_checked_at: nowIso, last_error: message })
          .eq("id", source.id);
        await supabase.from("exam_agent_runs").insert({
          job_key: JOB_KEY,
          exam_id: source.exam_id,
          phase: "watch",
          status: "error",
          error: message,
          input_summary: { source: source.name, url: source.url },
        });
      }
    }

    // Circuit breaker: park the job when a whole run only produced failures.
    if (summary.checked > 0 && summary.errors === summary.checked) {
      const failures = (state?.consecutive_failures ?? 0) + 1;
      await supabase
        .from("exam_job_state")
        .update({
          consecutive_failures: failures,
          paused: failures >= FAILURE_PAUSE_THRESHOLD,
          pause_reason:
            failures >= FAILURE_PAUSE_THRESHOLD ? "Every source failed repeatedly" : null,
          paused_at: failures >= FAILURE_PAUSE_THRESHOLD ? nowIso : null,
        })
        .eq("job_key", JOB_KEY);
    } else if ((state?.consecutive_failures ?? 0) > 0) {
      await supabase
        .from("exam_job_state")
        .update({ consecutive_failures: 0 })
        .eq("job_key", JOB_KEY);
    }

    return json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabase.from("exam_agent_runs").insert({
      job_key: JOB_KEY,
      phase: "watch",
      status: "error",
      error: message,
    });
    return json({ error: message, ...summary }, 500);
  } finally {
    await supabase.rpc("release_exam_job_lease", { _job_key: JOB_KEY, _result: summary });
  }
});

/** Writes new candidate rows, skipping anything already pending or already stored. */
async function queueItems(
  supabase: any,
  source: any,
  items: ExtractedItem[],
  nowIso: string
): Promise<number> {
  if (!items.length) return 0;

  const { data: pending } = await supabase
    .from("exam_review_queue")
    .select("proposed, target_table, status")
    .eq("exam_id", source.exam_id)
    .eq("status", "pending");

  const pendingKeys = new Set(
    (pending || []).map((p: any) => `${p.target_table}:${JSON.stringify(p.proposed?.key ?? p.proposed)}`)
  );

  const { data: existingResources } = await supabase
    .from("exam_resources")
    .select("url")
    .eq("exam_id", source.exam_id);
  const existingUrls = new Set((existingResources || []).map((r: any) => r.url));

  const { data: existingDates } = await supabase
    .from("exam_important_dates")
    .select("label, event_date")
    .eq("exam_id", source.exam_id);
  const existingDateKeys = new Set(
    (existingDates || []).map((d: any) => `${d.label}|${d.event_date}`)
  );

  const rows = items
    .filter((item) => {
      const dedupeKey = `${item.target_table}:${JSON.stringify(item.key)}`;
      if (pendingKeys.has(dedupeKey)) return false;
      if (item.target_table === "exam_resources" && existingUrls.has(item.proposed.url)) return false;
      if (
        item.target_table === "exam_important_dates" &&
        existingDateKeys.has(`${item.proposed.label}|${item.proposed.event_date}`)
      ) {
        return false;
      }
      return true;
    })
    .map((item) => ({
      exam_id: source.exam_id,
      source_id: source.id,
      slot_key: item.slot_key,
      target_table: item.target_table,
      change_type: item.change_type,
      proposed: { ...item.proposed, key: item.key, risk: item.risk },
      current_value: null,
      diff: null,
      source_url: source.url,
      source_snippet: item.snippet,
      retrieved_at: nowIso,
      status: "pending",
    }));

  if (!rows.length) return 0;
  const { error } = await supabase.from("exam_review_queue").insert(rows);
  if (error) throw error;
  return rows.length;
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
