import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";
import { corsHeaders } from "../_shared/cors.ts";
import { applyApprovedItem } from "../_shared/exam-approval.ts";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) return json({ error: "Unauthorized" }, 401);

    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData?.user) return json({ error: "Unauthorized" }, 401);

    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (profile?.role !== "admin") return json({ error: "Forbidden" }, 403);

    const body = await req.json();
    const action = String(body?.action ?? "");
    const ids: string[] = Array.isArray(body?.ids) ? body.ids.map(String) : [];
    const note: string | null = body?.note ? String(body.note).slice(0, 1000) : null;
    const overrides = body?.overrides && typeof body.overrides === "object" ? body.overrides : null;

    if (!["approve", "reject"].includes(action) || ids.length === 0 || ids.length > 50) {
      return json({ error: "Invalid request" }, 400);
    }

    const { data: items, error } = await admin
      .from("exam_review_queue")
      .select("*")
      .in("id", ids)
      .eq("status", "pending");
    if (error) throw error;

    const results: { id: string; ok: boolean; error?: string }[] = [];

    for (const item of items || []) {
      try {
        if (action === "reject") {
          await admin
            .from("exam_review_queue")
            .update({
              status: "rejected",
              reviewed_at: new Date().toISOString(),
              reviewed_by: userData.user.id,
              review_note: note,
            })
            .eq("id", item.id);
        } else {
          const payload = overrides && ids.length === 1
            ? { ...item.proposed, ...overrides }
            : item.proposed;
          await applyApprovedItem(admin, { ...item, proposed: payload }, userData.user.id);
          await admin
            .from("exam_review_queue")
            .update({
              status: "approved",
              reviewed_at: new Date().toISOString(),
              reviewed_by: userData.user.id,
              review_note: note,
            })
            .eq("id", item.id);
        }
        await admin.from("exam_agent_runs").insert({
          job_key: "exam-review-console",
          exam_id: item.exam_id,
          queue_item_id: item.id,
          phase: "review",
          action,
          reason: note,
          input_summary: { target_table: item.target_table, slot_key: item.slot_key },
        });
        results.push({ id: item.id, ok: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        results.push({ id: item.id, ok: false, error: message });
      }
    }

    return json({ results });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
