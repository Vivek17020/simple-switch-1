// Admin chatbot edge function — read-only DB + article access via tools.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SYSTEM_PROMPT = `You are the admin assistant for thebulletinbriefs.in — an Indian news + UPSC + jobs site.

You have READ-ONLY access to the database through tools. Use them aggressively to answer questions with real data instead of guessing.

You can:
- search_articles: find articles by keyword/category/status
- get_article: fetch full article content + SEO fields by id or slug
- list_categories: list site categories
- recent_jobs: list latest private jobs
- db_stats: aggregate counts (articles, jobs, comments, etc.)
- gsc_top_queries / gsc_low_ctr: pull search performance data when relevant
- propose_seo_edit: draft an SEO rewrite (meta_title/meta_description/seo_keywords/excerpt) for one article — the admin approves it via the UI; cap 3/day, article must be ≥7 days old
- seo_edit_quota: check today's remaining AI-edit quota and pending proposals

When the admin asks "what should I write next" or "what to update":
1. Call gsc_low_ctr and gsc_top_queries
2. Cross-reference with search_articles to see what already exists
3. Recommend concrete titles, target keywords, and which existing articles to refresh and how

When the admin asks to fix/improve/rewrite SEO for an article (or you spot a clear low-CTR opportunity), call propose_seo_edit for that article. After it returns, tell the admin "Proposal ready — review and approve above" in one short line. The UI auto-renders the proposal card; do NOT paste the proposed values into your reply.

Always be specific (article titles, slugs, numbers). Use markdown. Keep answers focused and actionable.`;

const tools = [
  {
    type: 'function',
    function: {
      name: 'search_articles',
      description: 'Search articles by keyword in title/content. Returns id, slug, title, published status, category, view counts.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Keyword to search in title or content' },
          published_only: { type: 'boolean' },
          limit: { type: 'number' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_article',
      description: 'Get full article by id or slug including content, meta_title, meta_description, seo_keywords, seo_score.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string' }, slug: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_categories',
      description: 'List all site categories with id, slug, name, parent_id.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'recent_jobs',
      description: 'List most recent private jobs.',
      parameters: { type: 'object', properties: { limit: { type: 'number' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'db_stats',
      description: 'Get aggregate stats: total articles, published articles, drafts, total jobs, comments, web stories, last published article.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gsc_top_queries',
      description: 'Top search queries from Google Search Console (last 28 days). Returns top 30 queries with clicks, impressions, ctr, position.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gsc_low_ctr',
      description: 'Pages with high impressions but low CTR — opportunities to rewrite titles/meta.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_seo_edit',
      description: 'Generate an AI proposal to rewrite SEO fields (meta_title, meta_description, seo_keywords, excerpt) for ONE published article ≥7 days old. Returns a proposalId and the diff. The admin must approve via the UI before it goes live. Daily cap of 3 approved edits applies. Use after picking the article with get_article/search_articles.',
      parameters: {
        type: 'object',
        properties: {
          articleId: { type: 'string', description: 'UUID of the article' },
          fields: {
            type: 'array',
            items: { type: 'string', enum: ['meta_title', 'meta_description', 'seo_keywords', 'excerpt'] },
            description: 'Which SEO fields to rewrite. Defaults to all four.',
          },
        },
        required: ['articleId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'seo_edit_quota',
      description: 'Check how many AI SEO edits remain today (cap 3/day) and list pending proposals awaiting approval.',
      parameters: { type: 'object', properties: {} },
    },
  },
];

async function runTool(name: string, args: any, admin: any, authHeader: string): Promise<any> {
  try {
    if (name === 'search_articles') {
      const q = String(args.query || '').slice(0, 100);
      const limit = Math.min(Number(args.limit) || 10, 25);
      let query = admin
        .from('articles')
        .select('id, slug, title, published, category_id, views_count, likes_count, published_at, updated_at')
        .or(`title.ilike.%${q}%,content.ilike.%${q}%`)
        .order('updated_at', { ascending: false })
        .limit(limit);
      if (args.published_only) query = query.eq('published', true);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    }
    if (name === 'get_article') {
      let q = admin.from('articles').select('id, slug, title, excerpt, content, meta_title, meta_description, seo_keywords, seo_score, published, published_at, updated_at, tags, category_id');
      if (args.id) q = q.eq('id', args.id);
      else if (args.slug) q = q.eq('slug', args.slug);
      else return { error: 'Provide id or slug' };
      const { data, error } = await q.maybeSingle();
      if (error) throw error;
      if (data?.content && data.content.length > 4000) data.content = data.content.slice(0, 4000) + '...[truncated]';
      return data;
    }
    if (name === 'list_categories') {
      const { data, error } = await admin.from('categories').select('id, slug, name, parent_id').limit(200);
      if (error) throw error;
      return data;
    }
    if (name === 'recent_jobs') {
      const limit = Math.min(Number(args.limit) || 10, 25);
      const { data, error } = await admin
        .from('private_jobs')
        .select('id, title, company, location, employment_type, posted_at, status, applies_count')
        .order('posted_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data;
    }
    if (name === 'db_stats') {
      const [a, ap, j, c, w, last] = await Promise.all([
        admin.from('articles').select('id', { count: 'exact', head: true }),
        admin.from('articles').select('id', { count: 'exact', head: true }).eq('published', true),
        admin.from('private_jobs').select('id', { count: 'exact', head: true }),
        admin.from('comments').select('id', { count: 'exact', head: true }),
        admin.from('web_stories').select('id', { count: 'exact', head: true }),
        admin.from('articles').select('title, slug, published_at').eq('published', true).order('published_at', { ascending: false }).limit(1).maybeSingle(),
      ]);
      return {
        total_articles: a.count,
        published_articles: ap.count,
        draft_articles: (a.count || 0) - (ap.count || 0),
        total_jobs: j.count,
        total_comments: c.count,
        total_web_stories: w.count,
        last_published: last.data,
      };
    }
    if (name === 'gsc_top_queries' || name === 'gsc_low_ctr') {
      const action = name === 'gsc_top_queries' ? 'top-queries' : 'low-ctr';
      const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/gsc-performance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: authHeader },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      return (json?.rows || []).slice(0, 25);
    }
    if (name === 'propose_seo_edit' || name === 'seo_edit_quota') {
      const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
      const action = name === 'seo_edit_quota' ? 'status' : 'propose';
      const res = await fetch(`${SUPABASE_URL}/functions/v1/ai-article-seo-edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: authHeader },
        body: JSON.stringify({ action, articleId: args.articleId, fields: args.fields }),
      });
      const json = await res.json();
      if (!res.ok) return { error: json?.error || `HTTP ${res.status}` };
      if (action === 'propose') {
        // Emit a marker the frontend renders as a SeoProposalCard
        return { __seo_proposal: json };
      }
      return json;
    }
    return { error: `Unknown tool ${name}` };
  } catch (e: any) {
    return { error: e.message || String(e) };
  }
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
    const userId = claims.claims.sub;

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: profile } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
    if (profile?.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Forbidden — admins only' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const threadId: string = body.threadId;
    const userMessage: string = body.message;
    if (!threadId || !userMessage) {
      return new Response(JSON.stringify({ error: 'threadId and message required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Verify thread ownership
    const { data: thread } = await admin.from('admin_chat_threads').select('id, user_id, title').eq('id', threadId).maybeSingle();
    if (!thread || thread.user_id !== userId) {
      return new Response(JSON.stringify({ error: 'Thread not found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Load last 20 messages
    const { data: history } = await admin
      .from('admin_chat_messages')
      .select('role, content')
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true })
      .limit(20);

    // Save user message
    await admin.from('admin_chat_messages').insert({
      thread_id: threadId,
      user_id: userId,
      role: 'user',
      content: userMessage,
    });

    // Auto-title from first message
    if (thread.title === 'New chat') {
      await admin.from('admin_chat_threads').update({
        title: userMessage.slice(0, 60),
        updated_at: new Date().toISOString(),
      }).eq('id', threadId);
    } else {
      await admin.from('admin_chat_threads').update({ updated_at: new Date().toISOString() }).eq('id', threadId);
    }

    const messages: any[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...(history || []).map((m: any) => ({ role: m.role, content: m.content })),
      { role: 'user', content: userMessage },
    ];

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY')!;

    // Tool-calling loop
    let finalText = '';
    const proposalsEmitted: any[] = [];
    for (let step = 0; step < 6; step++) {
      const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages,
          tools,
          tool_choice: 'auto',
        }),
      });
      if (!res.ok) {
        const t = await res.text();
        if (res.status === 429) throw new Error('AI rate limit hit, try again in a minute');
        if (res.status === 402) throw new Error('AI credits exhausted — add credits in workspace settings');
        throw new Error(`AI gateway ${res.status}: ${t}`);
      }
      const data = await res.json();
      const msg = data.choices?.[0]?.message;
      if (!msg) throw new Error('Empty AI response');

      if (msg.tool_calls && msg.tool_calls.length > 0) {
        messages.push(msg);
        for (const call of msg.tool_calls) {
          let args = {};
          try { args = JSON.parse(call.function.arguments || '{}'); } catch {}
          const result = await runTool(call.function.name, args, admin, authHeader);
          if (result && typeof result === 'object' && (result as any).__seo_proposal) {
            proposalsEmitted.push((result as any).__seo_proposal);
          }
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            content: JSON.stringify(result).slice(0, 8000),
          });
        }
        continue;
      }
      finalText = msg.content || '';
      break;
    }

    if (!finalText) finalText = 'I could not generate a response. Please try again.';

    // Append proposal markers — frontend renders them as approval cards
    for (const p of proposalsEmitted) {
      finalText += `\n\n\`\`\`seo-proposal\n${JSON.stringify(p)}\n\`\`\``;
    }

    // Save assistant message
    await admin.from('admin_chat_messages').insert({
      thread_id: threadId,
      user_id: userId,
      role: 'assistant',
      content: finalText,
    });

    return new Response(JSON.stringify({ reply: finalText }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    console.error('admin-chatbot error', e);
    return new Response(JSON.stringify({ error: e.message || String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
