// Global event intake for @thebulletinbriefsbot: /event JSON → pending global_events row → admin Approve/Decline card.
const EVENT_TYPES = ['hackathon', 'competition', 'workshop', 'conference', 'campus_festival', 'research_event', 'career_opportunity', 'other'] as const;
const FORMATS = ['online', 'in_person', 'hybrid'] as const;
const LIFECYCLES = ['scheduled', 'postponed', 'cancelled', 'moved_online'] as const;
const SITE_URL = 'https://www.thebulletinbriefs.in';
export const MAX_EVENTS_PER_MESSAGE = 10;

export type GlobalEventInput = {
  slug: string | null;
  title: string;
  event_type: (typeof EVENT_TYPES)[number];
  summary: string | null;
  full_description: string | null;
  organizer_name: string;
  official_url: string;
  source_url: string | null;
  format: (typeof FORMATS)[number];
  country_code: string | null;
  city_name: string | null;
  region_name: string | null;
  venue_name: string | null;
  eligibility: string | null;
  is_international: boolean;
  eligible_country_codes: string[];
  timezone: string;
  currency_code: string | null;
  price_amount: number | null;
  registration_deadline: string | null;
  starts_at: string;
  ends_at: string | null;
  source_identity: string | null;
  source_event_id: string | null;
  lifecycle_status: (typeof LIFECYCLES)[number];
};

type Result<T> = { ok: true; data: T } | { ok: false; reason: string };

const text = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim().slice(0, max);
  return t || null;
};

const isoDate = (v: unknown): string | null => {
  if (typeof v !== 'string' || !v.trim()) return null;
  const ts = Date.parse(v);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
};

const httpUrl = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
};

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function slugifyEventText(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/g, '');
}

export function countryNameFor(code: string): string | null {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}

export function parseEventPayload(input: string): Result<Record<string, unknown>[]> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return { ok: false, reason: 'The event details are not valid JSON. Send one JSON object or an array of event objects.' };
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  if (!list.length) return { ok: false, reason: 'The JSON array must contain at least one event.' };
  if (list.length > MAX_EVENTS_PER_MESSAGE) return { ok: false, reason: `Send at most ${MAX_EVENTS_PER_MESSAGE} events in one message.` };
  if (list.some((e) => !e || typeof e !== 'object' || Array.isArray(e))) {
    return { ok: false, reason: 'Send a JSON object or an array containing only event objects.' };
  }
  return { ok: true, data: list as Record<string, unknown>[] };
}

export function validateGlobalEventInput(value: unknown): Result<GlobalEventInput> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, reason: 'Each event must be a JSON object.' };
  const raw = value as Record<string, unknown>;

  const title = text(raw.title, 200);
  if (!title) return { ok: false, reason: 'title is required.' };
  const organizer = text(raw.organizer_name, 200);
  if (!organizer) return { ok: false, reason: `${title}: organizer_name is required.` };

  const eventType = String(raw.event_type ?? '').trim().toLowerCase();
  if (!(EVENT_TYPES as readonly string[]).includes(eventType)) {
    return { ok: false, reason: `${title}: event_type must be one of ${EVENT_TYPES.join(', ')}.` };
  }
  const format = String(raw.format ?? '').trim().toLowerCase();
  if (!(FORMATS as readonly string[]).includes(format)) {
    return { ok: false, reason: `${title}: format must be online, in_person, or hybrid.` };
  }
  const lifecycle = raw.lifecycle_status === undefined ? 'scheduled' : String(raw.lifecycle_status).trim().toLowerCase();
  if (!(LIFECYCLES as readonly string[]).includes(lifecycle)) {
    return { ok: false, reason: `${title}: lifecycle_status must be one of ${LIFECYCLES.join(', ')}.` };
  }

  const officialUrl = httpUrl(raw.official_url);
  if (!officialUrl) return { ok: false, reason: `${title}: official_url must be an http(s) link.` };
  const sourceUrl = raw.source_url === undefined || raw.source_url === null || raw.source_url === '' ? null : httpUrl(raw.source_url);
  if (raw.source_url && !sourceUrl) return { ok: false, reason: `${title}: source_url must be an http(s) link.` };

  const timezone = text(raw.timezone, 64) ?? 'UTC';
  if (!isValidTimezone(timezone)) return { ok: false, reason: `${title}: timezone must be a valid IANA name such as Asia/Kolkata.` };

  const startsAt = isoDate(raw.starts_at);
  if (!startsAt) return { ok: false, reason: `${title}: starts_at must be a valid ISO date.` };
  const endsAt = raw.ends_at ? isoDate(raw.ends_at) : null;
  if (raw.ends_at && !endsAt) return { ok: false, reason: `${title}: ends_at must be a valid ISO date.` };
  if (endsAt && Date.parse(endsAt) < Date.parse(startsAt)) return { ok: false, reason: `${title}: ends_at cannot be before starts_at.` };
  const deadline = raw.registration_deadline ? isoDate(raw.registration_deadline) : null;
  if (raw.registration_deadline && !deadline) return { ok: false, reason: `${title}: registration_deadline must be a valid ISO date.` };

  const currency = text(raw.currency_code, 3)?.toUpperCase() ?? null;
  if (currency && !/^[A-Z]{3}$/.test(currency)) return { ok: false, reason: `${title}: currency_code must be a three-letter code.` };
  let price: number | null = null;
  if (raw.price_amount !== undefined && raw.price_amount !== null && raw.price_amount !== '') {
    price = Number(raw.price_amount);
    if (!Number.isFinite(price) || price < 0) return { ok: false, reason: `${title}: price_amount must be zero or more.` };
    if (!currency) return { ok: false, reason: `${title}: currency_code is required when price_amount is given.` };
  }

  const countryCode = text(raw.country_code, 2)?.toUpperCase() ?? null;
  if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) return { ok: false, reason: `${title}: country_code must be a two-letter ISO code.` };
  const cityName = text(raw.city_name ?? raw.city, 120);
  if (format !== 'online' && (!countryCode || !cityName)) {
    return { ok: false, reason: `${title}: in-person and hybrid events need country_code and city_name.` };
  }
  if (cityName && !countryCode) return { ok: false, reason: `${title}: city_name needs a country_code.` };

  const eligibleRaw = raw.eligible_country_codes ?? [];
  if (!Array.isArray(eligibleRaw)) return { ok: false, reason: `${title}: eligible_country_codes must be an array.` };
  const eligible = [...new Set(eligibleRaw.map((c) => String(c).trim().toUpperCase()))];
  if (eligible.some((c) => !/^[A-Z]{2}$/.test(c))) return { ok: false, reason: `${title}: eligible_country_codes must be two-letter ISO codes.` };

  const sourceIdentity = text(raw.source_identity, 120)?.toLowerCase() ?? null;
  const sourceEventId = text(raw.source_event_id, 200);
  if (!sourceIdentity !== !sourceEventId) return { ok: false, reason: `${title}: source_identity and source_event_id must be given together.` };

  const slugRaw = text(raw.slug, 120);
  const slug = slugRaw ? slugifyEventText(slugRaw) : null;
  if (slugRaw && !slug) return { ok: false, reason: `${title}: slug is not valid.` };

  return {
    ok: true,
    data: {
      slug,
      title,
      event_type: eventType as GlobalEventInput['event_type'],
      summary: text(raw.summary, 600),
      full_description: text(raw.full_description, 8000),
      organizer_name: organizer,
      official_url: officialUrl,
      source_url: sourceUrl,
      format: format as GlobalEventInput['format'],
      country_code: countryCode,
      city_name: cityName,
      region_name: text(raw.region_name ?? raw.region, 120),
      venue_name: text(raw.venue_name, 200),
      eligibility: text(raw.eligibility, 600),
      is_international: raw.is_international === true,
      eligible_country_codes: eligible,
      timezone,
      currency_code: currency,
      price_amount: price,
      registration_deadline: deadline,
      starts_at: startsAt,
      ends_at: endsAt,
      source_identity: sourceIdentity,
      source_event_id: sourceEventId,
      lifecycle_status: lifecycle as GlobalEventInput['lifecycle_status'],
    },
  };
}

async function ensureCountries(supabase: any, codes: string[]): Promise<string | null> {
  if (!codes.length) return null;
  const { data, error } = await supabase.from('event_countries').select('iso_code, is_active').in('iso_code', codes);
  if (error) return 'Could not check the country list.';
  const known = new Map((data ?? []).map((r: any) => [r.iso_code, r.is_active]));
  for (const code of codes) {
    if (known.get(code) === false) return `Country ${code} is turned off in the event country list.`;
    if (known.has(code)) continue;
    const name = countryNameFor(code);
    if (!name) return `${code} is not a recognised country code.`;
    const { error: insertError } = await supabase.from('event_countries')
      .insert({ iso_code: code, name, slug: slugifyEventText(name) || code.toLowerCase(), is_active: true });
    if (insertError) {
      console.error('event country insert failed:', insertError.message);
      return `Could not add country ${code}.`;
    }
  }
  return null;
}

async function ensureCity(supabase: any, event: GlobalEventInput): Promise<Result<string | null>> {
  if (!event.city_name || !event.country_code) return { ok: true, data: null };
  const citySlug = slugifyEventText(event.city_name);
  const regionSlug = event.region_name ? slugifyEventText(event.region_name) : '';
  if (!citySlug) return { ok: false, reason: `${event.title}: city_name is not valid.` };
  const { data, error } = await supabase.from('event_cities').select('id, is_active')
    .eq('country_code', event.country_code).eq('region_slug', regionSlug).eq('city_slug', citySlug).maybeSingle();
  if (error) return { ok: false, reason: 'Could not check the city list.' };
  if (data) return data.is_active ? { ok: true, data: data.id } : { ok: false, reason: `${event.city_name} is turned off in the event city list.` };
  const { data: created, error: insertError } = await supabase.from('event_cities').insert({
    country_code: event.country_code,
    city_name: event.city_name,
    city_slug: citySlug,
    region_name: event.region_name ?? '',
    region_slug: regionSlug,
    timezone: event.timezone,
    is_active: true,
  }).select('id').single();
  if (insertError || !created) {
    console.error('event city insert failed:', insertError?.message);
    return { ok: false, reason: `Could not add city ${event.city_name}.` };
  }
  return { ok: true, data: created.id };
}

export type UpsertEventResult =
  | { ok: true; action: 'created' | 'updated' | 'unchanged'; id: string; slug: string; status: string; is_verified: boolean; event: GlobalEventInput }
  | { ok: false; reason: string };

const EXISTING_COLUMNS = 'id, slug, status, is_verified';

export async function findDuplicateEvent(supabase: any, event: GlobalEventInput): Promise<Result<any | null>> {
  const matches = new Map<string, any>();
  const lookups: Array<[string, (q: any) => any]> = [];
  if (event.source_identity && event.source_event_id) {
    lookups.push(['source', (q) => q.eq('source_identity', event.source_identity).eq('source_event_id', event.source_event_id)]);
  }
  if (event.slug) lookups.push(['slug', (q) => q.eq('slug', event.slug)]);
  lookups.push(['official_url', (q) => q.eq('official_url', event.official_url)]);
  for (const [label, apply] of lookups) {
    const { data, error } = await apply(supabase.from('global_events').select(EXISTING_COLUMNS)).limit(2);
    if (error) return { ok: false, reason: `Could not check for duplicates by ${label}.` };
    for (const row of data ?? []) matches.set(row.id, row);
  }
  if (matches.size > 1) {
    return { ok: false, reason: `${event.title}: the source id, slug, and official_url point to different listings. Use identifiers for one event.` };
  }
  return { ok: true, data: matches.size ? [...matches.values()][0] : null };
}

export async function upsertGlobalEvent(supabase: any, raw: unknown, options: { skipExisting?: boolean } = {}): Promise<UpsertEventResult> {
  const parsed = validateGlobalEventInput(raw);
  if (!parsed.ok) return parsed;
  const event = parsed.data;

  const countryCodes = [...new Set([event.country_code, ...event.eligible_country_codes].filter(Boolean) as string[])];
  const countryProblem = await ensureCountries(supabase, countryCodes);
  if (countryProblem) return { ok: false, reason: countryProblem };
  const city = await ensureCity(supabase, event);
  if (!city.ok) return city;

  const duplicate = await findDuplicateEvent(supabase, event);
  if (!duplicate.ok) return duplicate;

  const fields = {
    title: event.title,
    event_type: event.event_type,
    summary: event.summary,
    full_description: event.full_description,
    organizer_name: event.organizer_name,
    official_url: event.official_url,
    source_url: event.source_url,
    country_code: event.country_code,
    city_id: city.data,
    venue_name: event.venue_name,
    format: event.format,
    eligibility: event.eligibility,
    is_international: event.is_international,
    eligible_country_codes: event.eligible_country_codes,
    timezone: event.timezone,
    currency_code: event.currency_code,
    price_amount: event.price_amount,
    registration_deadline: event.registration_deadline,
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    source_identity: event.source_identity,
    source_event_id: event.source_event_id,
    lifecycle_status: event.lifecycle_status,
  };

  const existing = duplicate.data;
  if (existing) {
    if (options.skipExisting) return { ok: true, action: 'unchanged', id: existing.id, slug: existing.slug, status: existing.status, is_verified: existing.is_verified, event };
    // Updates keep the public URL and the current review state.
    const { data, error } = await supabase.from('global_events').update(fields).eq('id', existing.id)
      .select(EXISTING_COLUMNS).single();
    if (error || !data) {
      console.error('global event update failed:', error?.message);
      return { ok: false, reason: `${event.title}: could not be updated (${error?.message ?? 'unknown error'}).` };
    }
    return { ok: true, action: 'updated', id: data.id, slug: data.slug, status: data.status, is_verified: data.is_verified, event };
  }

  const slug = event.slug ?? `${slugifyEventText(event.title) || 'event'}-${crypto.randomUUID().slice(0, 8)}`;
  const { data, error } = await supabase.from('global_events')
    .insert({ ...fields, slug, status: 'pending', is_verified: false })
    .select(EXISTING_COLUMNS).single();
  if (error || !data) {
    console.error('global event insert failed:', error?.message);
    return { ok: false, reason: `${event.title}: could not be saved (${error?.message ?? 'unknown error'}).` };
  }
  return { ok: true, action: 'created', id: data.id, slug: data.slug, status: data.status, is_verified: data.is_verified, event };
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function when(value: string | null, tz: string): string {
  if (!value) return 'Not provided';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }).format(new Date(value)) + ` (${tz})`;
}

export function eventReviewCard(result: Extract<UpsertEventResult, { ok: true }>) {
  const e = result.event;
  const where = e.format === 'online' ? 'Online' : [e.venue_name, e.city_name, e.region_name, e.country_code].filter(Boolean).join(', ');
  const price = e.price_amount === null ? 'Not provided' : e.price_amount === 0 ? 'Free' : `${e.currency_code} ${e.price_amount}`;
  const live = result.status === 'published' && result.is_verified;
  const lines = [
    `<b>${result.action === 'created' ? '🆕 New event' : '🔄 Updated event'} · ${esc(e.title)}</b>`,
    `Type: ${esc(e.event_type.replace(/_/g, ' '))} · ${esc(e.format.replace('_', ' '))}`,
    `Organizer: ${esc(e.organizer_name)}`,
    `Where: ${esc(where || 'Not provided')}`,
    `Starts: ${esc(when(e.starts_at, e.timezone))}`,
    `Deadline: ${esc(when(e.registration_deadline, e.timezone))}`,
    `Price: ${esc(price)}${e.is_international ? ' · Open internationally' : ''}`,
    `<a href="${esc(e.official_url)}">Official page</a>`,
    '',
    live ? `✅ Live: <a href="${SITE_URL}/events/${esc(result.slug)}">${SITE_URL}/events/${esc(result.slug)}</a>`
      : result.status === 'pending' ? '⏳ Waiting for review — nothing is public yet.'
      : `Status: ${esc(result.status)}`,
  ];
  const reply_markup = result.status === 'pending'
    ? { inline_keyboard: [[
      { text: '✅ Approve & Publish', callback_data: `evpub:${result.id}` },
      { text: '❌ Decline', callback_data: `evrej:${result.id}` },
    ]] }
    : undefined;
  return { text: lines.join('\n'), reply_markup };
}

export function isEventReviewCallback(data: unknown): boolean {
  return /^ev(pub|rej):[0-9a-f-]{36}$/i.test(String(data ?? ''));
}

type Tg = (method: string, body: Record<string, unknown>) => Promise<any>;

export async function handleEventReviewCallback(supabase: any, callback: any, tg: Tg, adminIds: string[]): Promise<void> {
  const match = String(callback?.data ?? '').match(/^ev(pub|rej):([0-9a-f-]{36})$/i);
  if (!match) return;
  const [, action, id] = match;
  const answer = (t: string, alert = false) => tg('answerCallbackQuery', { callback_query_id: callback.id, text: t, show_alert: alert });

  if (!adminIds.includes(String(callback.from?.id ?? ''))) {
    await answer('You are not allowed to review events.', true);
    return;
  }
  const { data: row, error } = await supabase.from('global_events').select('id, slug, title, status').eq('id', id).maybeSingle();
  if (error || !row) { await answer('This event could not be found.', true); return; }
  if (row.status !== 'pending') { await answer('This event has already been reviewed.', true); return; }

  const now = new Date().toISOString();
  const update = action === 'pub'
    ? { status: 'published', is_verified: true, last_verified_at: now }
    : { status: 'archived', is_verified: false };
  const { data: saved, error: saveError } = await supabase.from('global_events').update(update)
    .eq('id', id).eq('status', 'pending').select('slug').maybeSingle();
  if (saveError || !saved) {
    console.error('event review update failed:', saveError?.message);
    await answer(`Could not ${action === 'pub' ? 'publish' : 'decline'} this event${saveError ? `: ${saveError.message}` : ''}.`, true);
    return;
  }

  const liveUrl = `${SITE_URL}/events/${saved.slug}`;
  const summary = action === 'pub'
    ? `✅ <b>Published</b> · ${esc(row.title)}\n<a href="${esc(liveUrl)}">${esc(liveUrl)}</a>`
    : `❌ <b>Declined</b> · ${esc(row.title)}`;
  await answer(action === 'pub' ? 'Published.' : 'Declined.');
  const chatId = callback.message?.chat?.id;
  const messageId = callback.message?.message_id;
  if (chatId && messageId) {
    await tg('editMessageText', { chat_id: chatId, message_id: messageId, text: summary, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: [] } });
  }
}

export const EVENT_TEMPLATE = {
  title: 'Event title',
  event_type: 'hackathon',
  format: 'hybrid',
  organizer_name: 'Organizer name',
  official_url: 'https://example.com/register',
  country_code: 'US',
  city_name: 'Cambridge',
  region_name: 'Massachusetts',
  venue_name: 'Venue (optional)',
  timezone: 'America/New_York',
  starts_at: 'YYYY-MM-DDTHH:mm:ssZ',
  ends_at: 'YYYY-MM-DDTHH:mm:ssZ',
  registration_deadline: 'YYYY-MM-DDTHH:mm:ssZ',
  currency_code: 'USD',
  price_amount: 0,
  is_international: true,
  eligible_country_codes: ['US', 'IN'],
  eligibility: 'Who can take part',
  summary: 'A short factual summary.',
  source_identity: 'devpost',
  source_event_id: 'example-123',
};

// ---------------- Bulk review (/events_review, /events_approve_all, /events_reject_all) ----------------

export const BULK_SOURCE_ALL = '*';
const BULK_CALLBACK = /^evbulk:(pub|rej):(.{1,50})$/;

export function isEventBulkCallback(data: unknown): boolean {
  return BULK_CALLBACK.test(String(data ?? ''));
}

/** Normalises the optional source argument; empty means every source. Callback data must stay ≤64 bytes. */
export function normalizeBulkSource(arg: string): string | null {
  const s = arg.trim();
  if (!s) return BULK_SOURCE_ALL;
  if (s.length > 50 || /[%_,()]/.test(s)) return null;
  return s;
}

function bulkQuery(query: any, action: 'pub' | 'rej', source: string, nowIso: string) {
  let q = query.eq('status', 'pending');
  if (source !== BULK_SOURCE_ALL) q = q.ilike('source_identity', source);
  // Only upcoming events can be published; past ones stay pending so they are never shown as live.
  if (action === 'pub') q = q.gte('starts_at', nowIso);
  return q;
}

export type PendingSummary = { total: number; upcoming: number; bySource: Array<{ source: string; total: number; upcoming: number }> };

export async function summarizePendingEvents(supabase: any, source = BULK_SOURCE_ALL, now = new Date()): Promise<PendingSummary> {
  let q = supabase.from('global_events').select('source_identity, starts_at').eq('status', 'pending');
  if (source !== BULK_SOURCE_ALL) q = q.ilike('source_identity', source);
  const { data, error } = await q.limit(5000);
  if (error) throw new Error(`Could not read pending events: ${error.message}`);
  const map = new Map<string, { total: number; upcoming: number }>();
  let upcoming = 0;
  for (const row of data ?? []) {
    const key = String(row.source_identity ?? 'manual');
    const entry = map.get(key) ?? { total: 0, upcoming: 0 };
    entry.total += 1;
    if (new Date(row.starts_at).getTime() >= now.getTime()) { entry.upcoming += 1; upcoming += 1; }
    map.set(key, entry);
  }
  const bySource = [...map.entries()].map(([s, v]) => ({ source: s, ...v })).sort((a, b) => b.total - a.total);
  return { total: (data ?? []).length, upcoming, bySource };
}

export async function bulkReviewEvents(supabase: any, action: 'pub' | 'rej', source: string, now = new Date()): Promise<number> {
  const nowIso = now.toISOString();
  const update = action === 'pub'
    ? { status: 'published', is_verified: true, last_verified_at: nowIso }
    : { status: 'archived', is_verified: false };
  const { data, error } = await bulkQuery(supabase.from('global_events').update(update), action, source, nowIso).select('id');
  if (error) throw new Error(`Bulk ${action === 'pub' ? 'publish' : 'decline'} failed: ${error.message}`);
  return (data ?? []).length;
}

export function bulkConfirmCard(action: 'pub' | 'rej', source: string, summary: PendingSummary) {
  const label = source === BULK_SOURCE_ALL ? 'all sources' : `source “${esc(source)}”`;
  const count = action === 'pub' ? summary.upcoming : summary.total;
  if (!count) {
    return { text: `ℹ️ No pending ${action === 'pub' ? 'upcoming ' : ''}events for ${label}.`, reply_markup: undefined };
  }
  const past = summary.total - summary.upcoming;
  const lines = action === 'pub'
    ? [`<b>Publish ${count} pending events?</b> (${label})`, past ? `${past} past events will stay pending.` : '', 'They go live on /events immediately.']
    : [`<b>Decline ${count} pending events?</b> (${label})`, 'They will be archived and never shown.'];
  return {
    text: lines.filter(Boolean).join('\n'),
    reply_markup: { inline_keyboard: [[
      { text: action === 'pub' ? `✅ Publish ${count}` : `❌ Decline ${count}`, callback_data: `evbulk:${action}:${source}` },
      { text: 'Cancel', callback_data: 'evbulk:rej:__cancel__' },
    ]] },
  };
}

export async function handleEventBulkCallback(supabase: any, callback: any, tg: Tg, adminIds: string[]): Promise<void> {
  const match = String(callback?.data ?? '').match(BULK_CALLBACK);
  if (!match) return;
  const [, rawAction, source] = match;
  const action = rawAction as 'pub' | 'rej';
  const answer = (t: string, alert = false) => tg('answerCallbackQuery', { callback_query_id: callback.id, text: t, show_alert: alert });
  if (!adminIds.includes(String(callback.from?.id ?? ''))) { await answer('You are not allowed to review events.', true); return; }
  const chatId = callback.message?.chat?.id;
  const messageId = callback.message?.message_id;
  const edit = (text: string) => chatId && messageId
    ? tg('editMessageText', { chat_id: chatId, message_id: messageId, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: [] } })
    : Promise.resolve();
  if (source === '__cancel__') { await answer('Cancelled.'); await edit('Cancelled — nothing changed.'); return; }
  await answer(action === 'pub' ? 'Publishing…' : 'Declining…');
  const n = await bulkReviewEvents(supabase, action, source);
  await edit(action === 'pub'
    ? `✅ <b>Published ${n} events</b>\n<a href="${esc(`${SITE_URL}/events`)}">${esc(`${SITE_URL}/events`)}</a>`
    : `❌ <b>Declined ${n} events</b>`);
}
