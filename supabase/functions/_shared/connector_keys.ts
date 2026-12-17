/**
 * Connector gateway keys for the bots.
 *
 * This Supabase project is external, so Lovable connector keys are not pushed
 * into its Edge Function secrets automatically and the env copies go stale.
 * The current keys are synced into Supabase Vault (service-role only) and read
 * here; the env values are only a fallback.
 */
type KeyName = 'lovable' | 'telegram' | 'bulletin' | 'gsc' | 'semrush' | 'firecrawl';

const VAULT_NAMES: Record<KeyName, string> = {
  lovable: 'conn_lovable_api_key',
  telegram: 'conn_telegram_api_key',
  bulletin: 'conn_bulletin_bot_token',
  gsc: 'conn_gsc_api_key',
  semrush: 'conn_semrush_api_key',
  firecrawl: 'conn_firecrawl_api_key',
};
const ENV_NAMES: Record<KeyName, string> = {
  lovable: 'LOVABLE_API_KEY',
  telegram: 'TELEGRAM_API_KEY',
  bulletin: 'TELEGRAM_BOT_TOKEN',
  gsc: 'GOOGLE_SEARCH_CONSOLE_API_KEY',
  semrush: 'SEMRUSH_API_KEY',
  firecrawl: 'FIRECRAWL_API_KEY',
};
const ADMIN_VAULT_NAME = 'conn_admin_telegram_ids';
const ADMIN_ENV_NAME = 'ALLOWED_ADMIN_TELEGRAM_IDS';
const BULLETIN_BOT_USERNAME = 'TheBulletinBriefsbot';

const UPSC_BOT_ID = 8806981807;
const GSC_PROPERTY = 'https://www.thebulletinbriefs.in/';
const GATEWAY = 'https://connector-gateway.lovable.dev';

let cache: Record<string, string> | null = null;
let cachedAt = 0;

async function rpc(name: string, args: Record<string, unknown> = {}) {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Supabase service credentials missing');
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`rpc ${name} failed [${res.status}]: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

/** Vault contents (cached 5 min); empty object on lookup failure. */
async function vaultSecrets(): Promise<Record<string, string>> {
  if (!cache || Date.now() - cachedAt > 5 * 60_000) {
    try {
      cache = (await rpc('get_connector_secrets')) ?? {};
      cachedAt = Date.now();
    } catch (e) {
      console.error('connector key lookup failed, using env:', e);
      cache = cache ?? {};
    }
  }
  return cache ?? {};
}

/** Returns the current connector key: Vault first (cached 5 min), env as fallback. */
export async function connectorKey(name: KeyName): Promise<string> {
  const secrets = await vaultSecrets();
  const v = secrets[VAULT_NAMES[name]] || Deno.env.get(ENV_NAMES[name]);
  if (!v) throw new Error(`${ENV_NAMES[name]} is not configured`);
  return v;
}

/** Raw BotFather token for @thebulletinbriefsbot: Vault first, env as fallback. */
export async function bulletinToken(): Promise<string> {
  const secrets = await vaultSecrets();
  const v = secrets[VAULT_NAMES.bulletin] || Deno.env.get(ENV_NAMES.bulletin);
  if (!v) throw new Error('TELEGRAM_BOT_TOKEN is not configured');
  return v;
}

/** Admin allow-list (comma-separated numeric Telegram IDs): Vault first, env as fallback. */
export async function adminTelegramIds(): Promise<string[]> {
  let raw = '';
  try {
    const secrets = await vaultSecrets();
    raw = secrets[ADMIN_VAULT_NAME] || Deno.env.get(ADMIN_ENV_NAME) || '';
  } catch (e) {
    console.error('admin id lookup failed, using env:', e);
    raw = Deno.env.get(ADMIN_ENV_NAME) ?? '';
  }
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * POST ?sync=connectors with {lovable, telegram, gsc}. The keys authenticate
 * themselves: they are only stored when they reach the UPSC bot and an owned
 * Search Console property for this site through the connector gateway.
 */
export async function syncConnectorKeys(req: Request): Promise<Response> {
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

  const body = await req.json().catch(() => null);
  const lovable = typeof body?.lovable === 'string' ? body.lovable.trim() : '';
  const telegram = typeof body?.telegram === 'string' ? body.telegram.trim() : '';
  const gsc = typeof body?.gsc === 'string' ? body.gsc.trim() : '';
  if (lovable.length < 20 || telegram.length < 20 || gsc.length < 20 || lovable.length > 4000 || telegram.length > 4000 || gsc.length > 4000) {
    return json({ ok: false, error: 'invalid body' }, 400);
  }

  const me = await fetch(`${GATEWAY}/telegram/getMe`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${lovable}`, 'X-Connection-Api-Key': telegram, 'Content-Type': 'application/json' },
    body: '{}',
  }).then((r) => r.json()).catch(() => null);
  if (me?.result?.id !== UPSC_BOT_ID) return json({ ok: false, error: 'telegram key rejected' }, 401);

  const sites = await fetch(`${GATEWAY}/google_search_console/webmasters/v3/sites`, {
    headers: { Authorization: `Bearer ${lovable}`, 'X-Connection-Api-Key': gsc },
  }).then((r) => r.json()).catch(() => null);
  const owned = (sites?.siteEntry ?? []).some(
    (s: any) => s.siteUrl === GSC_PROPERTY && ['siteOwner', 'siteFullUser'].includes(s.permissionLevel),
  );
  if (!owned) return json({ ok: false, error: 'search console key rejected' }, 401);

  // Optional Semrush key: stored only when it can actually query Semrush.
  const semrush = typeof body?.semrush === 'string' ? body.semrush.trim() : '';
  let semrushOk = false;
  if (semrush.length >= 20 && semrush.length <= 4000) {
    const r = await fetch(`${GATEWAY}/semrush/keywords/phrase_this?phrase=upsc&database=in&export_columns=Ph,Nq`, {
      headers: { Authorization: `Bearer ${lovable}`, 'X-Connection-Api-Key': semrush },
    }).then((x) => x.json()).catch(() => null);
    semrushOk = r?.status === 200 && Array.isArray(r?.data?.rows);
  }

  // Optional Firecrawl key: stored only when it can actually scrape through the gateway.
  const firecrawl = typeof body?.firecrawl === 'string' ? body.firecrawl.trim() : '';
  let firecrawlOk = false;
  if (firecrawl.length >= 20 && firecrawl.length <= 4000) {
    const r = await fetch(`${GATEWAY}/firecrawl/v2/map`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${lovable}`, 'X-Connection-Api-Key': firecrawl, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://www.thebulletinbriefs.in', limit: 1 }),
    }).then((x) => x.json()).catch(() => null);
    firecrawlOk = r?.success === true;
  }

  // Optional Bulletin bot token: stored only when it really is @TheBulletinBriefsbot.
  const bulletin = typeof body?.bulletin === 'string' ? body.bulletin.trim() : '';
  let bulletinOk = false;
  if (bulletin.length > 0 && bulletin.length <= 4000 && /^\d+:/.test(bulletin)) {
    const me = await fetch(`https://api.telegram.org/bot${bulletin}/getMe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }).then((r) => r.json()).catch(() => null);
    bulletinOk = me?.ok === true && me?.result?.username === BULLETIN_BOT_USERNAME;
  }

  // Optional admin allow-list: comma-separated numeric Telegram IDs.
  const adminIds = typeof body?.admin_ids === 'string' ? body.admin_ids.trim() : '';
  const adminIdsOk = adminIds.length > 0 && adminIds.length <= 2000 && /^\d+(\s*,\s*\d+)*$/.test(adminIds);

  await rpc('store_connector_secret', { _name: VAULT_NAMES.lovable, _value: lovable });
  await rpc('store_connector_secret', { _name: VAULT_NAMES.telegram, _value: telegram });
  await rpc('store_connector_secret', { _name: VAULT_NAMES.gsc, _value: gsc });
  if (semrushOk) await rpc('store_connector_secret', { _name: VAULT_NAMES.semrush, _value: semrush });
  if (firecrawlOk) await rpc('store_connector_secret', { _name: VAULT_NAMES.firecrawl, _value: firecrawl });
  if (bulletinOk) await rpc('store_connector_secret', { _name: VAULT_NAMES.bulletin, _value: bulletin });
  if (adminIdsOk) await rpc('store_connector_secret', { _name: ADMIN_VAULT_NAME, _value: adminIds });
  cache = null;
  return json({ ok: true, synced: ['lovable', 'telegram', 'gsc', ...(semrushOk ? ['semrush'] : []), ...(firecrawlOk ? ['firecrawl'] : []), ...(bulletinOk ? ['bulletin'] : []), ...(adminIdsOk ? ['admin_ids'] : [])] });
}

/** Key for AI gateway calls: the project's own LOVABLE_API_KEY (kept current by rotation), Vault as fallback. */
export async function aiKey(): Promise<string> {
  return Deno.env.get('LOVABLE_API_KEY') || (await connectorKey('lovable'));
}
