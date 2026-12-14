// AI Article SEO Edit — propose/apply/discard SEO metadata changes with safety caps.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DAILY_CAP = 3;
const MIN_GAP_MINUTES = 90;
const MIN_ARTICLE_AGE_DAYS = 7;
const ALLOWED_FIELDS = ['meta_title', 'meta_description', 'seo_keywords', 'excerpt'] as const;
type AllowedField = typeof ALLOWED_FIELDS[number];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function istDateKey(d = new Date()) {
  // IST = UTC+5:30
  const ist = new Date(d.getTime() + (5 * 60 + 30) * 60_000);
  return ist.toISOString().slice(0, 10);
}

function validateProposed(values: Record<string, unknown>): { ok: true; cleaned: Record<string, unknown> } | { ok: false; error: string } {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    if (!ALLOWED_FIELDS.includes(k as AllowedField)) {
      return { ok: false, error: `Field "${k}" not allowed` };
    }
    if (k === 'meta_title') {
      if (typeof v !== 'string' || !v.trim()) return { ok: false, error: 'meta_title must be a non-empty string' };
      if (v.length > 70) return { ok: false, error: 'meta_title too long (max 70 chars)' };
      cleaned[k] = v.trim();
    } else if (k === 'meta_description') {
      if (typeof v !== 'string' || !v.trim()) return { ok: false, error: 'meta_description must be a non-empty string' };
      if (v.length < 80 || v.length > 180) return { ok: false, error: 'meta_description must be 80–180 chars' };
      cleaned[k] = v.trim();
    } else if (k === 'excerpt') {
      if (typeof v !== 'string') return { ok: false, error: 'excerpt must be a string' };
      if (v.length > 320) return { ok: false, error: 'excerpt too long (max 320 chars)' };
      cleaned[k] = v.trim();
    } else if (k === 'seo_keywords') {
      if (!Array.isArray(v)) return { ok: false, error: 'seo_keywords must be array' };
      const arr = v.filter((x) => typeof x === 'string' && x.trim()).map((x) => String(x).trim()).slice(0, 12);
      cleaned[k] = arr;
    }
  }
  return { ok: true, cleaned };
}

async function callAI(article: any, fields: AllowedField[], gscHint: string): Promise<{ proposed: Record<string, unknown>; rationale: Record<string, string>; model: string }> {
  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY')!;
  const model = 'google/gemini-2.5-flash';
  const contentSnippet = (article.content || '').replace(/<[^>]+>/g, ' ').slice(0, 3500);
  const system = `You are an SEO editor for thebulletinbriefs.in (Indian news + UPSC + jobs). Rewrite ONLY the requested SEO fields to better match real search intent. Rules:
- meta_title: ≤60 chars, include primary keyword near the start, natural.
- meta_description: 140–160 chars, include primary + secondary keyword, active voice, no clickbait, ends with a clear value prop.
- seo_keywords: 5–8 specific phrases people actually search.
- excerpt: ≤260 chars, plain-English summary, no marketing fluff.
Do NOT change the article's facts. Do NOT propose a title that misrepresents the body. Return ONLY JSON.`;

  const user = `ARTICLE
Title: ${article.title}
Slug: ${article.slug}
Current meta_title: ${article.meta_title || '(none)'}
Current meta_description: ${article.meta_description || '(none)'}
Current excerpt: ${article.excerpt || '(none)'}
Current seo_keywords: ${JSON.stringify(article.seo_keywords || [])}
Published: ${article.published_at}
Content (truncated): ${contentSnippet}

${gscHint ? `SEARCH PERFORMANCE HINTS:\n${gscHint}\n` : ''}
Rewrite ONLY these fields: ${fields.join(', ')}.

Return JSON exactly in this shape:
{
  "proposed": { ${fields.map((f) => `"${f}": ...`).join(', ')} },
  "rationale": { ${fields.map((f) => `"${f}": "one short sentence"`).join(', ')} }
}`;

  const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 429) throw new Error('AI rate limit, try again in a minute');
    if (res.status === 402) throw new Error('AI credits exhausted — add credits in workspace settings');
    throw new Error(`AI gateway ${res.status}: ${t}`);
  }
  const data = await res.json();
  const txt = data.choices?.[0]?.message?.content || '{}';
  let parsed: any;
  try { parsed = JSON.parse(txt); } catch { throw new Error('AI returned invalid JSON'); }
  const proposed = parsed.proposed || {};
  const rationale = parsed.rationale || {};
  return { proposed, rationale, model };
}

async function fetchGscHint(authHeader: string, slug: string): Promise<string> {
  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const res = await fetch(`${SUPABASE_URL}/functions/v1/gsc-performance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authHeader },
      body: JSON.stringify({ action: 'low-ctr' }),
    });
    if (!res.ok) return '';
    const j = await res.json();
    const rows = (j?.rows || []).filter((r: any) => (r.page || '').includes(slug)).slice(0, 8);
    if (!rows.length) return '';
    return rows.map((r: any) => `- "${r.query || r.page}" — impressions ${r.impressions}, ctr ${(r.ctr * 100).toFixed(2)}%, position ${r.position?.toFixed?.(1)}`).join('\n');
  } catch {
    return '';
  }
}

async function getTodayStats(admin: any) {
  const today = istDateKey();
  const start = `${today}T00:00:00+05:30`;
  const { data, error } = await admin
    .from('ai_article_edits')
    .select('decided_at')
    .eq('status', 'approved')
    .gte('decided_at', start)
    .order('decided_at', { ascending: false });
  if (error) throw error;
  return {
    used: data?.length || 0,
    cap: DAILY_CAP,
    remaining: Math.max(0, DAILY_CAP - (data?.length || 0)),
    lastDecidedAt: data?.[0]?.decided_at || null,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.replace('Bearer ', '');
    const { data: claims, error: claimsErr } = await userClient.auth.getClaims(token);
    if (claimsErr || !claims?.claims) return json({ error: 'Unauthorized' }, 401);
    const userId = claims.claims.sub as string;

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: profile } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
    if (profile?.role !== 'admin') return json({ error: 'Forbidden — admins only' }, 403);

    const body = await req.json().catch(() => ({}));
    const action = body.action as string;

    if (action === 'status') {
      const stats = await getTodayStats(admin);
      const { data: pending } = await admin
        .from('ai_article_edits')
        .select('id, article_id, fields, proposed_values, previous_values, rationale, created_at, articles(title, slug)')
        .eq('status', 'proposed')
        .order('created_at', { ascending: false })
        .limit(20);
      return json({ stats, pending: pending || [] });
    }

    if (action === 'propose') {
      const articleId = String(body.articleId || '');
      const fieldsIn: string[] = Array.isArray(body.fields) ? body.fields : ['meta_title', 'meta_description', 'seo_keywords', 'excerpt'];
      const fields = fieldsIn.filter((f) => ALLOWED_FIELDS.includes(f as AllowedField)) as AllowedField[];
      if (!articleId || fields.length === 0) return json({ error: 'articleId and at least one allowed field required' }, 400);

      const { data: article, error: aErr } = await admin
        .from('articles')
        .select('id, slug, title, excerpt, content, meta_title, meta_description, seo_keywords, published, published_at')
        .eq('id', articleId)
        .maybeSingle();
      if (aErr || !article) return json({ error: 'Article not found' }, 404);
      if (!article.published || !article.published_at) return json({ error: 'Article must be published' }, 400);
      const ageDays = (Date.now() - new Date(article.published_at).getTime()) / 86_400_000;
      if (ageDays < MIN_ARTICLE_AGE_DAYS) {
        return json({ error: `Article too new (${ageDays.toFixed(1)}d). Min age ${MIN_ARTICLE_AGE_DAYS}d to allow AI edits.` }, 400);
      }

      const gscHint = await fetchGscHint(authHeader, article.slug);
      const { proposed, rationale, model } = await callAI(article, fields, gscHint);
      const v = validateProposed(proposed);
      if (!v.ok) return json({ error: `AI output invalid: ${v.error}`, proposed }, 422);

      const previous: Record<string, unknown> = {};
      for (const f of fields) previous[f] = (article as any)[f] ?? null;

      const { data: row, error: insErr } = await admin
        .from('ai_article_edits')
        .insert({
          article_id: article.id,
          user_id: userId,
          status: 'proposed',
          fields,
          previous_values: previous,
          proposed_values: v.cleaned,
          rationale,
          ai_model: model,
          thread_id: body.threadId || null,
        })
        .select('id, created_at')
        .single();
      if (insErr) throw insErr;

      return json({
        proposalId: row.id,
        articleId: article.id,
        slug: article.slug,
        title: article.title,
        fields,
        previous,
        proposed: v.cleaned,
        rationale,
        model,
        createdAt: row.created_at,
      });
    }

    if (action === 'apply') {
      const proposalId = String(body.proposalId || '');
      if (!proposalId) return json({ error: 'proposalId required' }, 400);

      const stats = await getTodayStats(admin);
      if (stats.remaining <= 0) {
        return json({ error: `Daily cap reached (${stats.used}/${stats.cap}). Try again tomorrow.` }, 429);
      }
      if (stats.lastDecidedAt) {
        const mins = (Date.now() - new Date(stats.lastDecidedAt).getTime()) / 60_000;
        if (mins < MIN_GAP_MINUTES) {
          return json({ error: `Wait ${Math.ceil(MIN_GAP_MINUTES - mins)} more minutes before next AI edit (min ${MIN_GAP_MINUTES}m gap).` }, 429);
        }
      }

      const { data: proposal, error: pErr } = await admin
        .from('ai_article_edits')
        .select('*')
        .eq('id', proposalId)
        .maybeSingle();
      if (pErr || !proposal) return json({ error: 'Proposal not found' }, 404);
      if (proposal.status !== 'proposed') return json({ error: `Proposal already ${proposal.status}` }, 400);

      // Apply optional client overrides (admin tweaked values before approving)
      let toApply = proposal.proposed_values as Record<string, unknown>;
      if (body.overrides && typeof body.overrides === 'object') {
        const merged = { ...toApply, ...body.overrides };
        const v = validateProposed(merged);
        if (!v.ok) return json({ error: v.error }, 422);
        toApply = v.cleaned;
      }

      const update: Record<string, unknown> = { ...toApply, updated_at: new Date().toISOString() };
      const { error: uErr } = await admin.from('articles').update(update).eq('id', proposal.article_id);
      if (uErr) throw uErr;

      const { error: mErr } = await admin
        .from('ai_article_edits')
        .update({ status: 'approved', decided_at: new Date().toISOString(), proposed_values: toApply })
        .eq('id', proposalId);
      if (mErr) throw mErr;

      const newStats = await getTodayStats(admin);
      return json({ ok: true, applied: toApply, stats: newStats });
    }

    if (action === 'discard') {
      const proposalId = String(body.proposalId || '');
      if (!proposalId) return json({ error: 'proposalId required' }, 400);
      const { error } = await admin
        .from('ai_article_edits')
        .update({ status: 'discarded', decided_at: new Date().toISOString() })
        .eq('id', proposalId)
        .eq('status', 'proposed');
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e: any) {
    console.error('ai-article-seo-edit error', e);
    return json({ error: e.message || String(e) }, 500);
  }
});
