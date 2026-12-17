import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const IST_HOURS = [8, 9, 14, 20, 21];

/** Pushes any suggested time that has drifted into the past onto the next free IST slot. */
function reslotPastTimes(recs: any) {
  if (!recs || typeof recs !== 'object') return;
  const used = new Set<string>();
  let n = 0;
  const bump = (arr: any[], atKey: string, localKey: string) => {
    (arr || []).forEach((item: any) => {
      const t = item?.[atKey] ? Date.parse(item[atKey]) : NaN;
      if (Number.isFinite(t) && t >= Date.now()) return;
      for (let attempt = 0; attempt < 60; attempt++) {
        const i = n + attempt;
        const d = new Date();
        d.setUTCDate(d.getUTCDate() + 1 + Math.floor(i / IST_HOURS.length));
        d.setUTCHours(IST_HOURS[i % IST_HOURS.length] - 6, 30, 0, 0);
        const iso = d.toISOString();
        if (used.has(iso)) continue;
        used.add(iso);
        n = i + 1;
        const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
        const pad = (x: number) => String(x).padStart(2, '0');
        item[atKey] = iso;
        item[localKey] =
          `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())} ${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())} IST`;
        item.rescheduled = true;
        return;
      }
    });
  };
  bump(recs.newArticleIdeas, 'suggestedPublishAt', 'suggestedPublishAtLocal');
  bump(recs.articlesToUpdate, 'suggestedUpdateAt', 'suggestedUpdateAtLocal');
  bump(recs.titleRewrites, 'suggestedUpdateAt', 'suggestedUpdateAtLocal');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.replace('Bearer ', '');
    const { data: claims, error: claimsErr } = await supabase.auth.getClaims(token);
    if (claimsErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: profile } = await admin.from('profiles').select('role').eq('id', claims.claims.sub).maybeSingle();
    if (profile?.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body: any = await req.json().catch(() => ({}));
    const { task = 'strategy', trending = [], lowCtr = [], nearTop = [], force = false, article = null, articles = [], articleCount = 0, gscOk = true, gscError = null, windowDays = 28, windowStart = null, windowEnd = null } = body;
    const windowLabel = windowDays <= 1 ? 'last 24 hours' : windowDays <= 2 ? 'last 48 hours' : `last ${windowDays} days`;
    const isShortWindow = windowDays <= 2;

    // ── 14-day plan task ─────────────────────────────────────────────
    // The app computes every number; the model only sequences the work and writes copy.
    if (task === 'plan') {
      const { mode = 'GROWTH', verdict = null, evidence = [], candidates = [] } = body;
      const cacheKey = `ai-plan:v1:${windowDays}d:${mode}`;
      if (!force) {
        const { data: cached } = await admin.from('gsc_insights_cache').select('payload, expires_at').eq('cache_key', cacheKey).maybeSingle();
        if (cached && new Date(cached.expires_at) > new Date()) {
          return new Response(JSON.stringify({ cached: true, ...cached.payload as any }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
      }
      const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
      if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY not configured');

      const MODE_FOCUS: Record<string, string> = {
        INDEXING: 'Pages are not getting indexed. Prioritise indexing and crawlability work: canonical/duplicate fixes, internal links to unindexed URLs, sitemap hygiene, resubmission. Do NOT fill the plan with new articles.',
        DISCOVERY: 'Indexed pages are not being discovered for queries. Prioritise internal linking from strong hubs, topical depth on existing pages and keyword-aligned titles.',
        RANKING: 'Pages rank but sit below page one. Prioritise content depth, entity coverage, internal links within the same topic cluster and freshness on near-top pages.',
        CTR: 'Impressions exist but clicks lag. Prioritise title and meta rewrites matched to search intent on the highest-impression low-CTR pages.',
        DECAY: 'Previously performing pages are losing traffic. Prioritise refreshing and re-dating those specific pages before anything new.',
        GROWTH: 'Fundamentals are healthy. Balance new topical coverage with strengthening pages already close to breaking through.',
      };

      const planPrompt = `You are an SEO operations planner for thebulletinbriefs.in (Indian news + UPSC + jobs).

SITE MODE (computed by the app, not by you): ${mode}
FOCUS FOR THIS MODE: ${MODE_FOCUS[mode] || MODE_FOCUS.GROWTH}
HEADLINE: ${verdict?.headline || 'n/a'}
BIGGEST BLOCKER: ${verdict?.blocker || 'n/a'}
DO THIS FIRST: ${verdict?.doThisFirst || 'n/a'}

EVIDENCE BUNDLE (the ONLY numbers you may use — quote them verbatim, never invent or recompute):
${JSON.stringify(evidence, null, 0)}

CANDIDATE PAGES (already scored by the app, window: ${windowLabel}):
${JSON.stringify((candidates || []).slice(0, 60), null, 0)}

RULES
- Every numeric claim must appear in the evidence bundle or the candidate list. If a number is not there, do not state one.
- Use probabilistic language ("likely", "should help"), never guarantees.
- A day may be an update day, internal-link day, indexing day, technical day or measurement day. Do NOT force daily publishing.
- Prefer improving an existing URL over creating a new one.
- Today is ${new Date().toISOString().slice(0, 10)} (UTC). Plan the next 14 calendar days starting tomorrow, one entry per day.

Return STRICT JSON only:
{
  "summary": string,
  "days": [
    {
      "day": number,
      "date": "YYYY-MM-DD",
      "type": "UPDATE" | "NEW_ARTICLE" | "INTERNAL_LINKS" | "INDEXING" | "TECHNICAL" | "MEASUREMENT",
      "title": string,
      "url": string | null,
      "action": string,
      "reason": string,
      "evidence": [string],
      "expectedImpact": "HIGH" | "MEDIUM" | "LOW",
      "effort": "LOW" | "MEDIUM" | "HIGH",
      "priority": "P0" | "P1" | "P2" | "P3",
      "checkBackAt": "YYYY-MM-DD"
    }
  ]
}`;

      const planRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages: [
            { role: 'system', content: 'You are a precise SEO operations planner. Output strict JSON only, no markdown. Never invent numbers.' },
            { role: 'user', content: planPrompt },
          ],
          response_format: { type: 'json_object' },
        }),
      });
      if (!planRes.ok) {
        const text = await planRes.text();
        if (planRes.status === 429) throw new Error('AI rate limit hit, try again in a minute');
        if (planRes.status === 402) throw new Error('AI credits exhausted — add credits in workspace settings');
        throw new Error(`AI gateway ${planRes.status}: ${text}`);
      }
      const planData = await planRes.json();
      let planParsed: any;
      try { planParsed = JSON.parse(planData.choices?.[0]?.message?.content || '{}'); } catch { planParsed = { days: [] }; }
      const payload = { plan: planParsed, mode, generatedAt: new Date().toISOString(), windowDays, windowLabel };
      await admin.from('gsc_insights_cache').upsert(
        { cache_key: cacheKey, payload, expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString() },
        { onConflict: 'cache_key' },
      );
      return new Response(JSON.stringify({ cached: false, ...payload }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── Per-article task ─────────────────────────────────────────────
    if (task === 'per-article' && article) {
      const cacheKey = `ai-per-article:${windowDays}d:${article.id}`;
      if (!force) {
        const { data: cached } = await admin.from('gsc_insights_cache').select('payload, expires_at').eq('cache_key', cacheKey).maybeSingle();
        if (cached && new Date(cached.expires_at) > new Date()) {
          return new Response(JSON.stringify({ cached: true, ...cached.payload as any }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
      }
      const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
      if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY not configured');

      const m = article.metrics || {};
      const zeroTraffic = !m.hasData || (m.impressions || 0) === 0;

      const prompt = `You are an SEO strategist for thebulletinbriefs.in (Indian news + UPSC + jobs). Analyze THIS ONE ARTICLE and return STRICT JSON only.

ARTICLE:
- Title: ${article.title}
- Slug: ${article.slug}
- URL: ${article.url}
- Category: ${article.category || 'n/a'}
- Meta title: ${article.meta_title || '(missing)'}
- Meta description: ${article.meta_description || '(missing)'}
- Excerpt: ${(article.excerpt || '').slice(0, 400)}
- Published: ${article.published_at} (age ${m.ageDays || '?'} days)

GSC METRICS (${windowLabel}):
- Impressions: ${m.impressions || 0}
- Clicks: ${m.clicks || 0}
- CTR: ${((m.ctr || 0) * 100).toFixed(2)}%
- Avg position: ${(m.position || 0).toFixed(1)}
- Recent clicks delta vs equivalent previous period: ${m.clicksDelta || 0}
${isShortWindow ? '- NOTE: this is a very recent, low-volume window. Treat zero/low numbers as "too early to judge" rather than failure, and focus on fast wins that can be shipped today.' : ''}

DIAGNOSIS FOCUS: ${zeroTraffic
  ? 'This article has ZERO impressions. Focus on discoverability — keyword-optimized title, missing/weak meta, thin content, no internal links, unclear topic focus. Suggest concrete keyword targets a news portal can rank for.'
  : (m.position >= 8 && m.position <= 20)
    ? 'This article is on page 2 (position 8-20). Focus on content depth, entity coverage, internal linking, and freshness signals to push to page 1.'
    : (m.ctr < 0.02 && m.impressions >= 50)
      ? 'This article has impressions but low CTR. Focus on title/meta rewrites that better match search intent.'
      : 'General optimization — identify the weakest signal and fix it.'}

Return JSON with this exact shape:
{
  "diagnosis": string (1-2 sentences),
  "priority": "high" | "medium" | "low",
  "titleRewrite": string,
  "metaRewrite": string,
  "contentAdditions": [string, string, ...] (3-5 concrete sections/paragraphs to add),
  "internalLinkTargets": [string, ...] (3 topic keywords to link out to internally),
  "keywordTargets": [string, ...] (3-5 primary + secondary keywords),
  "quickWins": [string, ...] (1-3 low-effort actions)
}`;

      const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages: [
            { role: 'system', content: 'You are an expert SEO strategist. Output strict JSON only, no markdown.' },
            { role: 'user', content: prompt },
          ],
          response_format: { type: 'json_object' },
        }),
      });
      if (!aiRes.ok) {
        const text = await aiRes.text();
        if (aiRes.status === 429) throw new Error('AI rate limit hit, try again in a minute');
        if (aiRes.status === 402) throw new Error('AI credits exhausted — add credits in workspace settings');
        throw new Error(`AI gateway ${aiRes.status}: ${text}`);
      }
      const aiData = await aiRes.json();
      const content = aiData.choices?.[0]?.message?.content || '{}';
      let parsed: any;
      try { parsed = JSON.parse(content); } catch { parsed = { raw: content }; }
      const payload = { recommendation: parsed, article: { id: article.id, slug: article.slug }, generatedAt: new Date().toISOString() };
      const expires = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      await admin.from('gsc_insights_cache').upsert({ cache_key: cacheKey, payload, expires_at: expires }, { onConflict: 'cache_key' });
      return new Response(JSON.stringify({ cached: false, ...payload }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ── Latest cached result (free — never calls the AI) ──────────────
    if (task === 'latest') {
      const { data: rows } = await admin
        .from('gsc_insights_cache')
        .select('payload, created_at')
        .like('cache_key', 'ai-recs:%')
        .order('created_at', { ascending: false })
        .limit(1);
      const latest = rows?.[0];
      if (!latest) {
        return new Response(JSON.stringify({ cached: true, recommendations: null }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const payload = latest.payload as any;
      // Re-slot any timing that has drifted into the past before returning.
      reslotPastTimes(payload?.recommendations);
      return new Response(JSON.stringify({ cached: true, ...payload }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Load already-implemented recommendations so we don't suggest them again
    const { data: implemented } = await admin
      .from('gsc_implemented_recommendations')
      .select('rec_type, rec_key, title');
    const implementedList = implemented || [];
    const implementedSummary = implementedList
      .map((r: any) => `- [${r.rec_type}] ${r.title || r.rec_key}`)
      .join('\n');

    const allArticleRows = Array.isArray(articles) ? articles : [];
    const zeroTrafficArticles = allArticleRows
      .filter((a: any) => (a.impressions || 0) === 0)
      .sort((a: any, b: any) => (b.ageDays || 0) - (a.ageDays || 0))
      .slice(0, 60);
    const highOpportunityArticles = [...allArticleRows]
      .sort((a: any, b: any) => (b.opportunityScore || 0) - (a.opportunityScore || 0))
      .slice(0, 80);
    const staleArticles = allArticleRows
      .filter((a: any) => (a.ageDays || 0) >= 60)
      .sort((a: any, b: any) => (b.opportunityScore || 0) - (a.opportunityScore || 0))
      .slice(0, 40);
    const articleContextHash = allArticleRows
      .slice(0, 20)
      .map((a: any) => `${a.id}:${a.opportunityScore || 0}:${a.impressions || 0}`)
      .join('|');

    const cacheKey = `ai-recs:v5:${windowDays}d:${implementedList.length}:${JSON.stringify({ t: trending.length, l: lowCtr.length, n: nearTop.length, a: allArticleRows.length, z: zeroTrafficArticles.length })}:${articleContextHash}:${(trending[0]?.query) || ''}`;
    if (!force) {
      const { data: cached } = await admin.from('gsc_insights_cache').select('payload, expires_at').eq('cache_key', cacheKey).maybeSingle();
      if (cached && new Date(cached.expires_at) > new Date()) {
        return new Response(JSON.stringify({ cached: true, ...cached.payload as any }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY not configured');

    const prompt = `You are an SEO strategist for thebulletinbriefs.in (Indian news + UPSC + jobs). Analyze the FULL published article catalog supplied below, plus Google Search Console context, and return STRICT JSON only.

CATALOG COVERAGE:
- Analysis window: ${windowLabel}${windowStart && windowEnd ? ` (${windowStart} → ${windowEnd} UTC)` : ''}. ALL metrics below come from this window only.
${isShortWindow ? '- This is a REAL-TIME window. Absolute numbers are small by design. Prioritize momentum, breaking topics and same-day/next-day publishing opportunities over long-term evergreen plays. Zero-impression articles here are NOT necessarily failing — they may simply be new.' : ''}
- Total published articles considered: ${articleCount || allArticleRows.length}
- Article rows included in this prompt are prioritized samples from the full catalog: high-opportunity, zero-impression, and stale articles.
- GSC status: ${gscOk ? 'available' : `unavailable for some metrics (${gscError || 'unknown error'}), so prioritize article metadata and freshness signals too`}.

HIGH-OPPORTUNITY ARTICLES FROM ALL ARTICLES:
${JSON.stringify(highOpportunityArticles, null, 0)}

ZERO-IMPRESSION / NO-DATA ARTICLES FROM ALL ARTICLES:
${JSON.stringify(zeroTrafficArticles, null, 0)}

STALE ARTICLES THAT MAY NEED FRESHNESS UPDATES:
${JSON.stringify(staleArticles, null, 0)}

TRENDING QUERIES (recent period vs equivalent previous period, matched to the ${windowLabel} window):
${JSON.stringify(trending.slice(0, 20), null, 0)}

LOW CTR HIGH IMPRESSIONS (need better titles/meta):
${JSON.stringify(lowCtr.slice(0, 15), null, 0)}

POSITION 8-20 (push to page 1):
${JSON.stringify(nearTop.slice(0, 15), null, 0)}

ALREADY IMPLEMENTED — DO NOT suggest these again or any near-duplicates:
${implementedSummary || '(none yet)'}

PRIORITIZATION RULES:
1. Base recommendations on the all-articles catalog, not only trending queries.
2. Include zero-impression older articles when they need discoverability fixes.
3. Include articles with high opportunityScore, low CTR, near page-one positions, or stale metadata/content.
4. For articlesToUpdate and titleRewrites, prefer existing article URLs from the supplied article catalog.
5. New article ideas should fill topic gaps discovered from the full catalog and GSC context.

Return JSON with this exact shape:
{
  "newArticleIdeas": [{"title": string, "targetKeyword": string, "whyItWillRank": string, "expectedClicks": number, "suggestedPublishAt": string, "suggestedPublishAtLocal": string, "timingReason": string}],
  "articlesToUpdate": [{"currentUrl": string, "whatToAdd": string, "targetKeywords": string[], "suggestedUpdateAt": string, "suggestedUpdateAtLocal": string, "timingReason": string}],
  "titleRewrites": [{"page": string, "currentIssue": string, "suggestedTitle": string, "suggestedMeta": string, "suggestedUpdateAt": string, "suggestedUpdateAtLocal": string, "timingReason": string}]
}

Provide 5 new ideas, 3 updates, 3 rewrites. Be specific and actionable. Exclude anything in the ALREADY IMPLEMENTED list.

TIMING RULES (very important — Google rewards consistent, well-timed publishing):
- Current UTC time is ${new Date().toISOString()}. Target audience is India (IST = UTC+5:30), primarily news/UPSC/jobs readers.
- For each item, suggest a concrete future datetime ${isShortWindow ? 'within the next 48 HOURS (this is a real-time window — speed matters more than perfect slotting)' : 'within the next 14 days'} for when the admin should publish (new ideas) or update (refreshes/rewrites).
- Prefer high-intent windows for Indian readers: weekday mornings 07:00-10:00 IST (news commute), afternoons 13:00-15:00 IST (job/UPSC readers), and evenings 19:00-22:00 IST. Avoid 00:00-06:00 IST.
- Sundays are good for long-form UPSC/analysis; Mon-Fri mornings are best for breaking/news; Tue-Thu are best for jobs and evergreen updates.
- Space items out — do NOT return the same datetime for multiple items.
- suggestedPublishAt / suggestedUpdateAt MUST be a valid ISO-8601 UTC string (ends with Z).
- suggestedPublishAtLocal / suggestedUpdateAtLocal MUST be the same instant formatted as "YYYY-MM-DD HH:mm IST" for admin display.
- timingReason: 1 short sentence explaining why that slot (audience behavior, news cycle, freshness, etc.).`;

    const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: 'You are an expert SEO strategist. Output strict JSON only, no markdown.' },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!aiRes.ok) {
      const text = await aiRes.text();
      if (aiRes.status === 429) throw new Error('AI rate limit hit, try again in a minute');
      if (aiRes.status === 402) throw new Error('AI credits exhausted — add credits in workspace settings');
      throw new Error(`AI gateway ${aiRes.status}: ${text}`);
    }

    const aiData = await aiRes.json();
    const content = aiData.choices?.[0]?.message?.content || '{}';
    let parsed: any;
    try { parsed = JSON.parse(content); } catch { parsed = { raw: content }; }

    // Defensive client-side filter as well — count what we drop so the UI can say so.
    const implementedKeys = new Set(implementedList.map((r: any) => `${r.rec_type}:${r.rec_key}`));
    let droppedAsImplemented = 0;
    const filterByKey = (arr: any[], type: string, keyFn: (x: any) => string) => {
      const before = (arr || []).length;
      const kept = (arr || []).filter((x) => !implementedKeys.has(`${type}:${keyFn(x)}`));
      droppedAsImplemented += before - kept.length;
      return kept;
    };
    if (parsed.newArticleIdeas) parsed.newArticleIdeas = filterByKey(parsed.newArticleIdeas, 'newArticleIdea', (x) => x.title || '');
    if (parsed.articlesToUpdate) parsed.articlesToUpdate = filterByKey(parsed.articlesToUpdate, 'articleToUpdate', (x) => x.currentUrl || '');
    if (parsed.titleRewrites) parsed.titleRewrites = filterByKey(parsed.titleRewrites, 'titleRewrite', (x) => x.page || '');

    // Fallback: guarantee a publish/update time on every item so the UI always shows timing.
    const IST_SLOTS = [8, 9, 14, 20, 21]; // preferred IST hours
    const SPREAD_DAYS = isShortWindow ? 2 : 14;
    const usedSlots = new Set<string>();
    const nextSlot = (i: number, kind: 'publish' | 'update') => {
      // spread across next 14 days starting tomorrow, cycling through slot hours
      for (let attempt = 0; attempt < 60; attempt++) {
        const dayOffset = (isShortWindow ? 0 : 1) + Math.floor((i + attempt) / IST_SLOTS.length) % SPREAD_DAYS;
        const hourIST = IST_SLOTS[(i + attempt) % IST_SLOTS.length];
        const d = new Date();
        d.setUTCDate(d.getUTCDate() + dayOffset);
        // convert IST hour to UTC (IST = UTC+5:30)
        const utcHour = hourIST - 5;
        const utcMinute = -30;
        d.setUTCHours(utcHour, utcMinute + 60, 0, 0); // normalize
        d.setUTCMinutes(d.getUTCMinutes() - 60);
        const iso = d.toISOString();
        const key = iso.slice(0, 13);
        if (!usedSlots.has(key)) {
          usedSlots.add(key);
          const istDate = new Date(d.getTime() + 5.5 * 3600 * 1000);
          const pad = (n: number) => String(n).padStart(2, '0');
          const local = `${istDate.getUTCFullYear()}-${pad(istDate.getUTCMonth() + 1)}-${pad(istDate.getUTCDate())} ${pad(istDate.getUTCHours())}:${pad(istDate.getUTCMinutes())} IST`;
          const reason = kind === 'publish'
            ? 'Indian high-intent reading window; spaced from other picks to avoid cannibalization.'
            : 'Refresh timed to a peak reader window so Google re-crawls when engagement is highest.';
          return { iso, local, reason };
        }
      }
      return null;
    };
    const ensureTiming = (arr: any[], kind: 'publish' | 'update', atKey: string, localKey: string) => {
      (arr || []).forEach((item, idx) => {
        const at = item[atKey];
        const parsedAt = at ? Date.parse(at) : NaN;
        const isPast = Number.isFinite(parsedAt) && parsedAt < Date.now();
        if (!at || !item[localKey] || isPast) {
          const slot = nextSlot(idx, kind);
          if (slot) {
            item[atKey] = isPast || !at ? slot.iso : at;
            item[localKey] = isPast || !item[localKey] ? slot.local : item[localKey];
            item.timingReason = item.timingReason || slot.reason;
          }
        }
      });
    };
    ensureTiming(parsed.newArticleIdeas, 'publish', 'suggestedPublishAt', 'suggestedPublishAtLocal');
    ensureTiming(parsed.articlesToUpdate, 'update', 'suggestedUpdateAt', 'suggestedUpdateAtLocal');
    ensureTiming(parsed.titleRewrites, 'update', 'suggestedUpdateAt', 'suggestedUpdateAtLocal');

    const payload = { recommendations: parsed, generatedAt: new Date().toISOString(), windowDays, windowLabel, droppedAsImplemented };
    const expires = new Date(Date.now() + (isShortWindow ? 1 : 6) * 3600 * 1000).toISOString();
    await admin.from('gsc_insights_cache').upsert({ cache_key: cacheKey, payload, expires_at: expires }, { onConflict: 'cache_key' });

    return new Response(JSON.stringify({ cached: false, ...payload }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e: any) {
    console.error('gsc-ai-recommendations error', e);
    return new Response(JSON.stringify({ error: e.message || String(e) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
