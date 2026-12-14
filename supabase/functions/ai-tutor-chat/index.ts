import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { createLovableAiGatewayProvider } from "../_shared/ai-gateway.ts";
import { streamText } from "npm:ai";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FREE_DAILY_QUERIES = 5;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Sign in to use the AI Tutor", code: "unauthorized" }, 401);
    }

    const { question, chapterId, examName, chapterTitle } = await req.json();
    if (!question || typeof question !== "string" || question.length > 4000) {
      return json({ error: "A valid question is required" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Authenticate the user from their token
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    const user = userData?.user;
    if (userErr || !user) {
      return json({ error: "Sign in to use the AI Tutor", code: "unauthorized" }, 401);
    }

    // Quota check with daily reset
    const { data: profile } = await admin
      .from("profiles")
      .select("daily_free_queries_used, free_queries_reset_on, is_premium, bonus_ai_credits")
      .eq("id", user.id)
      .maybeSingle();

    const today = new Date().toISOString().slice(0, 10);
    const stale = !profile || profile.free_queries_reset_on !== today;
    let used = stale ? 0 : (profile?.daily_free_queries_used ?? 0);
    let bonus = profile?.bonus_ai_credits ?? 0;
    const isPremium = profile?.is_premium ?? false;

    if (!isPremium) {
      if (used >= FREE_DAILY_QUERIES) {
        if (bonus > 0) bonus -= 1;
        else return json({ error: "Daily AI limit reached", code: "quota_exceeded" }, 200);
      } else {
        used += 1;
      }
      await admin
        .from("profiles")
        .update({ daily_free_queries_used: used, free_queries_reset_on: today, bonus_ai_credits: bonus })
        .eq("id", user.id);
    }

    // Semantic cache lookup
    const cacheKey = `${examName ?? ""}::${chapterId ?? ""}::${question.trim().toLowerCase()}`;
    const { data: cached } = await admin
      .from("semantic_cache")
      .select("response_text, sources")
      .eq("query_text", cacheKey)
      .maybeSingle();

    if (cached) {
      await admin.from("ai_query_log").insert({ user_id: user.id, chapter_id: chapterId ?? null, question, answer: cached.response_text });
      return json({ answer: cached.response_text, sources: cached.sources ?? [], cached: true });
    }

    // Gather grounded context: chapter notes + user PDF chunks
    const contextParts: string[] = [];
    const sources: string[] = [];
    if (chapterId) {
      const { data: chapter } = await admin
        .from("chapters_and_topics")
        .select("title, subject, notes_markdown")
        .eq("id", chapterId)
        .maybeSingle();
      if (chapter?.notes_markdown) {
        contextParts.push(`OFFICIAL NOTES (${chapter.subject} — ${chapter.title}):\n${chapter.notes_markdown.slice(0, 6000)}`);
        sources.push("chapter notes");
      }
    }
    {
      const { data: chunks } = await admin
        .from("document_embeddings")
        .select("content_chunk, source_label")
        .eq("user_id", user.id)
        .limit(5);
      if (chunks?.length) {
        contextParts.push(
          "STUDENT'S UPLOADED NOTES:\n" + chunks.map((c) => `[${c.source_label ?? "note"}] ${c.content_chunk}`).join("\n").slice(0, 4000),
        );
        sources.push("your uploaded PDFs");
      }
    }

    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "AI service not configured" }, 500);
    const gateway = createLovableAiGatewayProvider(key);

    const system = `You are an expert ${examName ?? "competitive exam"} tutor for Indian students. Answer the student's doubt step by step. Use LaTeX ($...$ inline, $$...$$ display) for all math/physics/chemistry formulas. Base your answer on the provided notes when available, and end with one short practice tip. Keep it clear and exam-focused.${chapterTitle ? ` Current topic: ${chapterTitle}.` : ""}`;

    const result = streamText({
      model: gateway("google/gemini-2.5-flash"),
      system,
      prompt: `${contextParts.length ? contextParts.join("\n\n") + "\n\n" : ""}STUDENT QUESTION: ${question}`,
    });
    const answer = await result.text;

    await admin.from("semantic_cache").insert({ query_text: cacheKey, response_text: answer, sources });
    await admin.from("ai_query_log").insert({ user_id: user.id, chapter_id: chapterId ?? null, question, answer });

    return json({ answer, sources, cached: false });
  } catch (e) {
    console.error("ai-tutor-chat error:", e);
    return json({ error: e instanceof Error ? e.message : "AI tutor unavailable" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
