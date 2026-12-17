import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "openai/gpt-5.6-sol";

const SYSTEM = `You transcribe scanned pages of Indian government exam papers.
Return the page text exactly as printed, one line per printed line.
Keep question numbers and option markers such as "1." and "(a)".
Do not summarise, translate, reorder, or add commentary. Return plain text only.`;

/** Tier 3: OCR for the pages that have no usable text layer. Images come from the browser. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json();
    const images: { page?: number; dataUrl?: string }[] = Array.isArray(body?.images) ? body.images : [];
    const valid = images.filter((i) => typeof i.dataUrl === "string" && i.dataUrl.startsWith("data:image/"));

    if (!valid.length) {
      return new Response(JSON.stringify({ error: "Send at least one page image" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (valid.length > 20) {
      return new Response(JSON.stringify({ error: "Send at most 20 pages per request" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new Error("AI is not configured for this project");

    const pages: { page: number; text: string }[] = [];
    for (const [index, image] of valid.entries()) {
      const res = await fetch(GATEWAY, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: SYSTEM },
            {
              role: "user",
              content: [
                { type: "text", text: "Transcribe this exam paper page." },
                { type: "image_url", image_url: { url: image.dataUrl } },
              ],
            },
          ],
        }),
      });

      if (!res.ok) {
        const detail = await res.text();
        if (res.status === 429) throw new Error("AI rate limit reached. Try again in a minute.");
        if (res.status === 402) throw new Error("AI credits exhausted. Add credits to continue.");
        throw new Error(`OCR failed (${res.status}): ${detail.slice(0, 300)}`);
      }

      const data = await res.json();
      pages.push({
        page: image.page ?? index + 1,
        text: (data.choices?.[0]?.message?.content || "").trim(),
      });
    }

    return new Response(JSON.stringify({ pages }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "OCR failed";
    console.error("ocr-exam-pages", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
