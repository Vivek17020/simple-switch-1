import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const GATEWAY = 'https://connector-gateway.lovable.dev/semrush';
const DEFAULT_DOMAIN = 'thebulletinbriefs.in';
const CACHE_TTL_MS = 7 * 24 * 3600 * 1000;

function unavailable(reason: string) {
  return new Response(JSON.stringify({ available: false, reason }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function semrush(path: string, params: Record<string, string>) {
  const lovableKey = Deno.env.get('LOVABLE_API_KEY');
  const connKey = Deno.env.get('SEMRUSH_API_KEY');
  if (!lovableKey || !connKey) throw new Error('semrush_not_connected');
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${GATEWAY}${path}?${qs}`, {
    headers: {
      'Authorization': `Bearer ${lovableKey}`,
      'X-Connection-Api-Key': connKey,
      'Allow-Limit-Offset': 'true',
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Semrush ${res.status}: ${text}`);
  return JSON.parse(text);
}

function toRows(data: any): any[] {
  const cols: string[] = data?.data?.columnNames || [];
  const rows: any[][] = data?.data?.rows || [];
  return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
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
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: claims, error: claimsErr } = await supabase.auth.getClaims(authHeader.replace('Bearer ', ''));
    if (claimsErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: profile } = await admin.from('profiles').select('role').eq('id', claims.claims.sub).maybeSingle();
    if (profile?.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (!Deno.env.get('SEMRUSH_API_KEY') || !Deno.env.get('LOVABLE_API_KEY')) {
      return unavailable('Semrush is not connected to this project yet.');
    }

    const body: any = await req.json().catch(() => ({}));
    const {
      action = 'demand',
      domain = DEFAULT_DOMAIN,
      database = 'in',
      keywords = [],
      forceRefresh = false,
      limit = 25,
    } = body;

    const cacheKey = `semrush:${action}:${database}:${domain}:${(keywords || []).slice(0, 20).join('|')}`;
    if (!forceRefresh) {
      const { data: cached } = await admin
        .from('gsc_insights_cache')
        .select('payload, expires_at')
        .eq('cache_key', cacheKey)
        .maybeSingle();
      if (cached && new Date(cached.expires_at) > new Date()) {
        return new Response(JSON.stringify({ available: true, cached: true, ...(cached.payload as any) }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    let payload: any = {};

    if (action === 'demand') {
      const data = await semrush('/domains/domain_ranks', {
        domain,
        database,
        export_columns: 'Db,Dn,Rk,Or,Ot,Oc,Ad,At,Ac',
      });
      const organic = await semrush('/domains/domain_organic', {
        domain,
        database,
        display_limit: String(limit),
        export_columns: 'Ph,Po,Nq,Cp,Ur,Tr,Kd',
      });
      payload = { overview: toRows(data)[0] || null, topKeywords: toRows(organic) };
    } else if (action === 'keywords') {
      const phrase = (keywords || [])[0];
      if (!phrase) return unavailable('No keyword provided.');
      const [related, questions] = await Promise.all([
        semrush('/keywords/phrase_related', { phrase, database, display_limit: String(limit), export_columns: 'Ph,Nq,Cp,Kd,Co' }),
        semrush('/keywords/phrase_questions', { phrase, database, display_limit: String(limit), export_columns: 'Ph,Nq,Cp,Kd' }),
      ]);
      payload = { phrase, related: toRows(related), questions: toRows(questions) };
    } else if (action === 'gaps') {
      const competitors = await semrush('/domains/domain_domains', {
        domain,
        database,
        display_limit: String(limit),
        export_columns: 'Dn,Cr,Np,Or,Ot',
      });
      payload = { competitors: toRows(competitors) };
    } else {
      return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    await admin.from('gsc_insights_cache').upsert(
      { cache_key: cacheKey, payload, expires_at: new Date(Date.now() + CACHE_TTL_MS).toISOString() },
      { onConflict: 'cache_key' },
    );

    return new Response(JSON.stringify({ available: true, cached: false, ...payload }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    const msg = e?.message || String(e);
    console.error('semrush-insights error', msg);
    if (msg.includes('semrush_not_connected')) return unavailable('Semrush is not connected to this project yet.');
    if (msg.includes('TOTAL LIMIT EXCEEDED')) {
      return unavailable('The Semrush API quota is exhausted — upgrade your Semrush plan or wait for the quota to reset.');
    }
    return new Response(JSON.stringify({ error: msg }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});