/**
 * telegram-to-upsc — paste-ready single file for the SECOND Supabase project.
 *
 * Turns captured Telegram channel posts into a UPSC Briefs article draft in the
 * MAIN project's database. Admin-only; drafts are never published directly.
 *
 * Set these secrets on the second project:
 *   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (main project values)
 *   LOVABLE_API_KEY (for the AI gateway)
 *
 * Deploy with JWT verification OFF — admin auth is checked in code below.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MODEL = 'openai/gpt-6-astra';

const SYSTEM_PROMPT = `You are a senior UPSC Civil Services content editor.

You are given raw notes copied from a Telegram channel. Turn them into one clean,
exam-ready UPSC Briefs article.

Rules:
- Use ONLY the facts present in the supplied notes. Never invent data, dates, numbers or schemes.
- Write for UPSC aspirants: crisp, factual, syllabus-aware.
- Structure with HTML: <h2>/<h3> headings, <p>, <ul><li>. No markdown, no <html>/<body> wrapper.
- Recommended sections when the notes support them: Why in News, Background, Key Facts,
  Significance, Way Forward, Prelims Pointers (bullet list of one-line facts).
- Keep the article between 500 and 1100 words. A shorter fully-grounded article is correct.

Return STRICT JSON only:
{
  "title": "...",
  "excerpt": "1-2 sentence summary",
  "content": "<h2>...</h2><p>...</p>",
  "meta_title": "under 60 chars",
  "meta_description": "under 160 chars",
  "tags": ["..."],
  "seo_keywords": ["..."]
}`;

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 90);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Streams the gateway Responses API and returns the accumulated output text. */
async function generate(apiKey: string, notes: string): Promise<string> {
  const res = await fetch('https://ai.gateway.lovable.dev/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Lovable-API-Key': apiKey,
      'X-Lovable-AIG-SDK': 'fetch',
    },
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      instructions: SYSTEM_PROMPT,
      input: `TELEGRAM CHANNEL NOTES\n\n${notes}\n\nWrite the UPSC Briefs article now. Return strict JSON only.`,
      reasoning: { effort: 'medium', summary: 'auto' },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AI gateway ${res.status}: ${body}`);
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let out = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const evt = JSON.parse(payload);
        if (evt.type === 'response.output_text.delta' && typeof evt.delta === 'string') {
          out += evt.delta;
        } else if (evt.type === 'response.completed' && !out) {
          out = evt.response?.output_text ?? '';
        }
      } catch {
        // partial event line — ignore
      }
    }
  }
  return out;
}

function parseJson(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);

    const anon = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await anon.auth.getUser();
    if (userErr || !userData?.user) return json({ error: 'Unauthorized' }, 401);

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: profile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', userData.user.id)
      .maybeSingle();
    if (profile?.role !== 'admin') return json({ error: 'Forbidden' }, 403);

    const apiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!apiKey) return json({ error: 'LOVABLE_API_KEY is not configured' }, 500);

    const body = await req.json().catch(() => ({}));
    const postIds: string[] = Array.isArray(body.post_ids) ? body.post_ids.slice(0, 20) : [];
    const categoryId: string | undefined = body.category_id;
    const scheduledAt: string | null = body.scheduled_at ?? null;

    if (!postIds.length) return json({ error: 'No posts selected' }, 400);
    if (!categoryId) return json({ error: 'No UPSC category selected' }, 400);

    const { data: posts, error: postsErr } = await admin
      .from('telegram_channel_posts')
      .select('id, text, chat_title, posted_at')
      .in('id', postIds)
      .order('posted_at', { ascending: true });
    if (postsErr) throw postsErr;

    const notes = (posts ?? [])
      .map((p) => `[${p.posted_at ?? 'unknown time'}] ${p.text ?? ''}`)
      .filter((n) => n.trim().length > 10)
      .join('\n\n---\n\n');

    if (!notes) return json({ error: 'The selected posts have no usable text' }, 400);

    const raw = await generate(apiKey, notes.slice(0, 40000));
    const parsed = parseJson(raw);
    if (!parsed?.title || !parsed?.content) {
      return json({ error: 'The AI returned an unusable draft. Try again.' }, 502);
    }

    const title = String(parsed.title).trim();
    const content = String(parsed.content);
    const words = content.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    let slug = slugify(title) || `upsc-brief-${Date.now()}`;

    const { data: existing } = await admin.from('articles').select('id').eq('slug', slug).maybeSingle();
    if (existing) slug = `${slug}-${Date.now().toString().slice(-5)}`;

    const status = scheduledAt ? 'scheduled' : 'draft';

    const { data: article, error: insertErr } = await admin
      .from('articles')
      .insert({
        title,
        slug,
        content,
        excerpt: parsed.excerpt ? String(parsed.excerpt) : null,
        author: 'TheBulletinBriefs UPSC Desk',
        category_id: categoryId,
        meta_title: parsed.meta_title ? String(parsed.meta_title) : null,
        meta_description: parsed.meta_description ? String(parsed.meta_description) : null,
        tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 10) : [],
        seo_keywords: Array.isArray(parsed.seo_keywords)
          ? parsed.seo_keywords.map(String).slice(0, 15)
          : [],
        reading_time: Math.max(1, Math.round(words / 220)),
        published: false,
        status,
        published_at: scheduledAt,
      })
      .select('id, title, slug, status, published_at')
      .single();
    if (insertErr) throw insertErr;

    await admin
      .from('telegram_channel_posts')
      .update({ status: 'converted', article_id: article.id })
      .in('id', postIds);

    return json({ success: true, article });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('telegram-to-upsc error:', msg);
    return json({ error: msg }, 500);
  }
});
