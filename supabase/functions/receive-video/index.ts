import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-sync-secret, authorization, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BodySchema = z.object({
  title: z.string().trim().min(1).max(500),
  youtube_url: z.string().trim().url().max(500),
  description: z.string().max(10_000).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
  published_at: z.string().optional().nullable(),
  source_run_id: z.string().trim().min(1).max(200),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const expected = Deno.env.get("VIDEO_SYNC_SECRET");
    if (!expected) {
      return new Response(JSON.stringify({ error: "Server not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const provided = req.headers.get("x-sync-secret");
    if (provided !== expected) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "invalid json" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const parsed = BodySchema.safeParse(json);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: parsed.error.flatten().fieldErrors }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const body = parsed.data;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Dedup by source_run_id
    const { data: existing, error: dupErr } = await supabase
      .from("homepage_videos")
      .select("id")
      .eq("source_run_id", body.source_run_id)
      .maybeSingle();

    if (dupErr) {
      console.error("dedup lookup error", dupErr);
    }

    if (existing) {
      return new Response(
        JSON.stringify({ ok: true, deduped: true, id: existing.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: inserted, error } = await supabase
      .from("homepage_videos")
      .insert({
        title: body.title,
        youtube_url: body.youtube_url,
        description: body.description ?? null,
        category: body.category && body.category.length > 0 ? body.category : "all",
        source_run_id: body.source_run_id,
        is_active: true,
      })
      .select("id")
      .single();

    if (error) {
      console.error("insert error", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("✅ Ingested video", inserted.id, "from run", body.source_run_id);

    return new Response(JSON.stringify({ ok: true, id: inserted.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("receive-video fatal", e);
    return new Response(JSON.stringify({ error: e?.message ?? "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
