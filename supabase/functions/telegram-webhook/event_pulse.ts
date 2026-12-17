// Weekly global event pulse for @thebulletinbriefsbot (pg_cron `bulletin-event-pulse`).
// Free source: the community-reviewed tech-conferences/conference-data repo on GitHub (no API key).
// Every new listing is saved pending/unverified; admins publish with ONE confirm tap on the
// existing bulk card (evbulk:pub:conference-data). Nothing goes live without that tap.
import { BULK_SOURCE_ALL, bulkConfirmCard, summarizePendingEvents, upsertGlobalEvent } from './global_event_review.ts';

export const PULSE_SOURCE = 'conference-data';
const FEED_BASE = 'https://raw.githubusercontent.com/tech-conferences/conference-data/main/conferences';
export const PULSE_TOPICS = [
  'data', 'devops', 'security', 'opensource', 'api', 'general', 'sre', 'iot', 'networking', 'testing',
  'python', 'javascript', 'typescript', 'golang', 'java', 'dotnet', 'android', 'ios', 'kotlin', 'php',
] as const;
const TOPIC_LABEL: Record<string, string> = {
  data: 'AI, data and machine learning', devops: 'DevOps and cloud', security: 'cybersecurity', opensource: 'open source',
  api: 'APIs', general: 'software development', sre: 'site reliability engineering', iot: 'IoT', networking: 'networking',
  testing: 'software testing', python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript', golang: 'Go',
  java: 'Java', dotnet: '.NET', android: 'Android', ios: 'iOS', kotlin: 'Kotlin', php: 'PHP',
};
export const MIN_LEAD_DAYS = 7;
export const MAX_LEAD_DAYS = 365;
export const MAX_NEW_PER_RUN = 40;
const DAY = 86_400_000;

type FeedItem = Record<string, unknown>;
type Send = (chatId: number | string, text: string, extra?: Record<string, unknown>) => Promise<any>;

let countryIndex: Map<string, string> | null = null;
/** English country name → ISO 3166-1 alpha-2, built from Intl so no list is hand-maintained. */
export function countryCodeFor(name: string): string | null {
  if (!countryIndex) {
    countryIndex = new Map();
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      try { const n = names.of(code); if (n && n !== code && !["EU", "EZ", "UN", "UK", "QO", "DD", "SU", "YU", "CS", "ZR", "TP", "BU", "FX", "XA", "XB", "XK"].includes(code)) countryIndex.set(n.toLowerCase(), code); } catch { /* skip */ }
    }
    for (const [alias, code] of [['usa', 'US'], ['u.s.a.', 'US'], ['u.s.', 'US'], ['us', 'US'], ['uk', 'GB'], ['u.k.', 'GB'], ['england', 'GB'], ['scotland', 'GB'], ['wales', 'GB'], ['the netherlands', 'NL'], ['czech republic', 'CZ'], ['south korea', 'KR'], ['korea', 'KR'], ['türkiye', 'TR'], ['turkey', 'TR'], ['uae', 'AE'], ['russia', 'RU'], ['vietnam', 'VN'], ['taiwan', 'TW']]) countryIndex.set(alias, code);
  }
  return countryIndex.get(name.trim().toLowerCase()) ?? null;
}

const dateOnly = (v: unknown): string | null => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) ? v : null;

/** Maps one feed record to the standard event JSON, or returns why it fails a trust gate. */
export function mapFeedItem(item: FeedItem, topic: string, now = new Date()): { ok: true; data: Record<string, unknown> } | { ok: false; reason: string } {
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (name.length < 4 || name.length > 200) return { ok: false, reason: 'name' };
  let url: URL;
  try { url = new URL(String(item.url ?? '')); } catch { return { ok: false, reason: 'url' }; }
  if (url.protocol !== 'https:') return { ok: false, reason: 'url' };
  const start = dateOnly(item.startDate);
  const end = dateOnly(item.endDate) ?? start;
  if (!start || !end || end < start) return { ok: false, reason: 'dates' };
  const startMs = Date.parse(`${start}T00:00:00Z`);
  if (startMs < now.getTime() + MIN_LEAD_DAYS * DAY || startMs > now.getTime() + MAX_LEAD_DAYS * DAY) return { ok: false, reason: 'window' };

  const online = item.online === true;
  const city = typeof item.city === 'string' ? item.city.trim() : '';
  const countryName = typeof item.country === 'string' ? item.country.trim() : '';
  const physical = !!city && !!countryName && !/^online$/i.test(countryName);
  const countryCode = physical ? countryCodeFor(countryName) : null;
  if (physical && !countryCode) return { ok: false, reason: 'country' };
  if (!physical && !online) return { ok: false, reason: 'location' };
  const format = physical ? (online ? 'hybrid' : 'in_person') : 'online';
  const label = TOPIC_LABEL[topic] ?? 'technology';
  const where = physical ? ` in ${city}, ${countryName}` : ' held online';

  return {
    ok: true,
    data: {
      title: name,
      event_type: 'conference',
      summary: `${name} is ${/^[aeiou.]/i.test(label) ? "an" : "a"} ${label} conference${where}. Check the official site for the agenda, tickets and registration.`,
      organizer_name: url.hostname.replace(/^www\./, ''),
      official_url: url.toString(),
      source_url: `https://github.com/tech-conferences/conference-data/blob/main/conferences/${start.slice(0, 4)}/${topic}.json`,
      format,
      country_code: countryCode,
      city_name: physical ? city : null,
      is_international: true,
      timezone: 'UTC',
      starts_at: `${start}T00:00:00.000Z`,
      ends_at: `${end}T23:59:00.000Z`,
      source_identity: PULSE_SOURCE,
      source_event_id: `${start}-${url.hostname}${url.pathname}`.toLowerCase().slice(0, 200),
      lifecycle_status: 'scheduled',
    },
  };
}

/** Official site must answer 2xx/3xx over HTTPS; dead or broken sites are never staged. */
async function siteIsLive(url: string): Promise<boolean> {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'TheBulletinBriefsBot/1.0 (+https://www.thebulletinbriefs.in)' } });
      await res.body?.cancel();
      if (res.ok) return true;
      if (method === 'GET' || ![403, 405, 501].includes(res.status)) return false;
    } catch { if (method === 'GET') return false; }
  }
  return false;
}

export async function fetchPulseCandidates(now = new Date(), fetcher: typeof fetch = fetch) {
  const years = [...new Set([now.getUTCFullYear(), new Date(now.getTime() + MAX_LEAD_DAYS * DAY).getUTCFullYear()])];
  const seen = new Set<string>();
  const out: Record<string, unknown>[] = [];
  const skipped: Record<string, number> = {};
  for (const year of years) for (const topic of PULSE_TOPICS) {
    let items: unknown;
    try {
      const res = await fetcher(`${FEED_BASE}/${year}/${topic}.json`, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) { await res.body?.cancel(); continue; }
      items = await res.json();
    } catch { continue; }
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const mapped = mapFeedItem(item as FeedItem, topic, now);
      if (!mapped.ok) { skipped[mapped.reason] = (skipped[mapped.reason] ?? 0) + 1; continue; }
      const key = String(mapped.data.source_event_id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(mapped.data);
    }
  }
  out.sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
  return { candidates: out, skipped };
}

export async function runEventPulse(supabase: any, send: Send, adminIds: string[], opts: { now?: Date; liveCheck?: (u: string) => Promise<boolean> } = {}) {
  const now = opts.now ?? new Date();
  const liveCheck = opts.liveCheck ?? siteIsLive;
  const { candidates, skipped } = await fetchPulseCandidates(now);
  let created = 0, existing = 0, dead = 0, invalid = 0;
  for (const raw of candidates) {
    if (created >= MAX_NEW_PER_RUN) break;
    const { data: dup } = await supabase.from('global_events').select('id')
      .eq('source_identity', PULSE_SOURCE).eq('source_event_id', raw.source_event_id).limit(1);
    if (dup?.length) { existing++; continue; }
    if (!(await liveCheck(String(raw.official_url)))) { dead++; continue; }
    const result = await upsertGlobalEvent(supabase, raw, { skipExisting: true });
    if (!result.ok) invalid++;
    else if (result.action === 'created') created++;
    else existing++;
  }
  const summary = await summarizePendingEvents(supabase, PULSE_SOURCE, now);
  const card = bulkConfirmCard('pub', PULSE_SOURCE, summary);
  const header = [
    '🌐 <b>Weekly event pulse</b>',
    `New tech conferences staged: <b>${created}</b> (cap ${MAX_NEW_PER_RUN}/week)`,
    `Already listed: ${existing} · dead official site: ${dead} · failed checks: ${invalid + Object.values(skipped).reduce((a, b) => a + b, 0)}`,
    'Checks: trusted feed, starts 7–365 days ahead, live HTTPS site, real country/city, no duplicates.',
    '',
  ].join('\n');
  for (const id of adminIds) await send(id, header + card.text, card.reply_markup ? { reply_markup: card.reply_markup } : {});
  return { ok: true, created, existing, dead, invalid, skipped, pending: summary.upcoming };
}
export { BULK_SOURCE_ALL };
