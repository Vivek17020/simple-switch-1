import { bulkReviewEvents, handleEventBulkCallback, upsertGlobalEvent } from './global_event_review.ts';
import { importEventRows, normalizeEventFileRow, parseEventFile, readTelegramEventFile, shouldPromptForEventUpload } from './event_file_intake.ts';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

Deno.test('event commands without inline JSON request a JSON file upload', () => {
  assert(shouldPromptForEventUpload('/event', ''), '/event must prompt for a file.');
  assert(shouldPromptForEventUpload('/events', '   '), '/events must prompt for a file.');
  assert(!shouldPromptForEventUpload('/event', '{"title":"Event"}'), 'Keep inline JSON supported.');
  assert(!shouldPromptForEventUpload('/status', ''), 'Unrelated commands must not prompt for event files.');
});

const scraper = {
  id: '123456', title: 'Paris Tech Workshop', event_format: 'Class', organizer_name: 'Tech Labs',
  url: 'https://www.eventbrite.com/e/paris-tech-tickets-123456?aff=search',
  start_date: '2027-02-02T18:00:00+01:00', end_date: '2027-02-02', duration_minutes: 120,
  timezone: 'Europe/Paris', venue_country: 'FR', venue_city: 'Paris', venue_region: 'IDF',
  currency: 'EUR', price_min: 9.85, is_free: false,
  description: '<p>Learn technology</p>', full_description: '<script>untrusted</script><p>Workshop</p>',
};

function store() {
  const tables: Record<string, any[]> = {
    event_countries: [{ iso_code: 'FR', is_active: true }],
    event_cities: [{ id: 'paris', country_code: 'FR', city_slug: 'paris', region_slug: 'idf', is_active: true }],
    global_events: [],
  };
  const from = (table: string) => {
    const filters: Array<(r: any) => boolean> = [];
    let pending: { action: 'insert' | 'update'; values: any } | undefined;
    let limit = Infinity;
    const run = () => {
      if (pending?.action === 'insert') {
        const row = { id: crypto.randomUUID(), ...pending.values }; tables[table].push(row); return [row];
      }
      const rows = tables[table].filter((r) => filters.every((f) => f(r)));
      if (pending?.action === 'update') { const values = pending.values; rows.forEach((r) => Object.assign(r, values)); }
      return rows.slice(0, limit);
    };
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return q; },
      is: (k: string, v: unknown) => { filters.push((r) => (r[k] ?? null) === v); return q; },
      in: (k: string, v: unknown[]) => { filters.push((r) => v.includes(r[k])); return q; },
      ilike: (k: string, v: string) => { filters.push((r) => String(r[k]).toLowerCase() === v.toLowerCase()); return q; },
      gte: (k: string, v: string) => { filters.push((r) => String(r[k]) >= v); return q; },
      limit: (n: number) => { limit = n; return q; },
      insert: (values: any) => { pending = { action: 'insert', values }; return q; },
      update: (values: any) => { pending = { action: 'update', values }; return q; },
      single: async () => ({ data: run()[0] ?? null, error: null }),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (v: any) => void) => resolve({ data: run(), error: null }),
    };
    return q;
  };
  return { from, tables };
}

Deno.test('Eventbrite export preserves dates, location and listed price, repairing date-only end', () => {
  const row = normalizeEventFileRow(scraper);
  assert(row.ends_at === '2027-02-02T19:00:00.000Z', 'Duration must repair end to 19:00 UTC.');
  assert(row.price_amount === 9.85 && row.currency_code === 'EUR', 'Keep the actual listed price.');
  assert(row.event_type === 'workshop' && row.country_code === 'FR' && row.city_name === 'Paris', 'Map the Eventbrite fields.');
  assert(row.official_url === 'https://www.eventbrite.com/e/paris-tech-tickets-123456', 'Remove source tracking.');
});

Deno.test('JSON file accepts a 197-event array and rejects malformed rows', () => {
  const parsed = parseEventFile(JSON.stringify(Array(197).fill(scraper)));
  assert(parsed.ok && parsed.data.length === 197, 'Accept the four-country batch size.');
  assert(!parseEventFile('[null]').ok && !parseEventFile('bad json').ok, 'Invalid data must fail.');
  assert(parseEventFile(JSON.stringify({ events: [scraper] })).ok, 'Accept events wrapper.');
});

Deno.test('JSON upload stages new records privately and repeat uploads skip duplicates', async () => {
  const db = store();
  const now = new Date('2026-12-02T00:00:00Z');
  const first = await importEventRows(db, [scraper, scraper], now);
  assert(first.created === 1 && first.duplicates === 1, 'Only one listing for repeated source IDs.');
  const live = db.tables.global_events[0];
  assert(live.status === 'pending' && live.is_verified === false, 'Do not publish before approval.');
  live.status = 'published'; live.is_verified = true;
  const again = await importEventRows(db, [{ ...scraper, title: 'Changed unapproved title' }], now);
  assert(again.duplicates === 1 && db.tables.global_events.length === 1, 'Repeat upload must not create a second listing.');
  assert(live.title === 'Paris Tech Workshop' && live.status === 'published', 'Do not alter live content on upload.');
});

Deno.test('different source IDs for the same title, start and country are duplicates', async () => {
  const db = store();
  const now = new Date('2026-12-02T00:00:00Z');
  const result = await importEventRows(db, [scraper, { ...scraper, id: 'second', url: 'https://example.org/same-event' }], now);
  assert(result.created === 1 && result.duplicates === 1, 'Same event facts must not duplicate.');
});

Deno.test('cancelled, past and invalid events are reported without insertion', async () => {
  const db = store();
  const result = await importEventRows(db, [
    { ...scraper, is_cancelled: true },
    { ...scraper, start_date: '2026-01-01T12:00:00Z', end_date: null },
    { ...scraper, organizer_name: null },
  ], new Date('2026-12-02T00:00:00Z'));
  assert(result.skipped === 2 && result.invalid === 1 && db.tables.global_events.length === 0, 'Reject all three unsafe records.');
});

Deno.test('Telegram JSON download flows through intake and admin approval to public-ready rows', async () => {
  const db = store();
  const calls: string[] = [];
  const tg = (method: string) => { calls.push(method); return Promise.resolve({ file_path: 'documents/events.json' }); };
  const file = await readTelegramEventFile({ file_id: 'file-id', file_name: 'events.json', file_size: 1000 }, tg, 'test-token',
    (() => Promise.resolve(new Response(JSON.stringify([scraper])))) as typeof fetch);
  assert(file.ok, 'Download and parse the Telegram document.');
  await importEventRows(db, file.data, new Date('2026-12-02T00:00:00Z'));
  assert(db.tables.global_events.filter((r) => r.status === 'published' && r.is_verified).length === 0, 'No public record before approval.');
  await handleEventBulkCallback(db, { id: 'cb', data: 'evbulk:pub:*', from: { id: 7 } }, tg, ['7']);
  assert(db.tables.global_events.filter((r) => r.status === 'published' && r.is_verified).length === 1, 'Admin confirmation makes the listing publicly readable.');
});

Deno.test('non-admin approval cannot publish an uploaded event', async () => {
  const db = store();
  await importEventRows(db, [scraper], new Date('2026-12-02T00:00:00Z'));
  await handleEventBulkCallback(db, { id: 'cb', data: 'evbulk:pub:*', from: { id: 99 } }, () => Promise.resolve(null), ['7']);
  assert(db.tables.global_events[0].status === 'pending', 'Only allow-listed admins may publish.');
});

Deno.test('bulk approval never publishes pending past events', async () => {
  const db = store();
  db.tables.global_events.push({ id: 'past', status: 'pending', is_verified: false, starts_at: '2026-01-01T00:00:00Z' });
  const count = await bulkReviewEvents(db, 'pub', '*', new Date('2026-12-02T00:00:00Z'));
  assert(count === 0 && db.tables.global_events[0].status === 'pending', 'Past events remain private.');
});

Deno.test('skipExisting upsert never modifies duplicate content', async () => {
  const db = store();
  const raw = normalizeEventFileRow(scraper);
  await upsertGlobalEvent(db, raw);
  const result = await upsertGlobalEvent(db, { ...raw, title: 'Unapproved change' }, { skipExisting: true });
  assert(result.ok && result.action === 'unchanged' && db.tables.global_events[0].title === scraper.title, 'Skip rather than update.');
});

Deno.test('oversized files are rejected before downloading', async () => {
  let called = false;
  const result = await readTelegramEventFile({ file_id: 'id', file_name: 'events.json', file_size: 9 * 1024 * 1024 },
    () => { called = true; return Promise.resolve(null); }, 'test-token');
  assert(!result.ok && !called, 'Oversized file must not reach Telegram download.');
});