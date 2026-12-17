import { parseEventPayload, upsertGlobalEvent, validateGlobalEventInput } from './global_event_review.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const base = {
  title: 'Global AI Hack',
  event_type: 'hackathon',
  format: 'online',
  organizer_name: 'Open Labs',
  official_url: 'https://events.example.org/ai-hack',
  timezone: 'Europe/London',
  starts_at: '2027-03-01T09:00:00Z',
  ends_at: '2027-03-02T18:00:00Z',
  source_identity: 'Devpost',
  source_event_id: 'ai-hack-2027',
};

// Minimal in-memory stand-in for the Supabase query builder.
function createStore(events: Record<string, unknown>[] = []) {
  const tables: Record<string, Record<string, unknown>[]> = {
    event_countries: [{ iso_code: 'GB', is_active: true }],
    event_cities: [],
    global_events: events,
  };
  const writes: Array<{ table: string; action: string; values: Record<string, unknown> }> = [];
  const builder = (table: string) => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    let pending: { action: 'insert' | 'update'; values: Record<string, unknown> } | null = null;
    const run = () => {
      if (pending?.action === 'insert') {
        const row = { id: crypto.randomUUID(), ...pending.values };
        tables[table].push(row);
        writes.push({ table, action: 'insert', values: pending.values });
        return [row];
      }
      const rows = tables[table].filter((r) => filters.every((f) => f(r)));
      if (pending?.action === 'update') {
        rows.forEach((r) => Object.assign(r, pending!.values));
        writes.push({ table, action: 'update', values: pending.values });
      }
      return rows;
    };
    const q: any = {
      select: () => q,
      insert: (values: Record<string, unknown>) => { pending = { action: 'insert', values }; return q; },
      update: (values: Record<string, unknown>) => { pending = { action: 'update', values }; return q; },
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return q; },
      in: (k: string, v: unknown[]) => { filters.push((r) => v.includes(r[k])); return q; },
      limit: () => q,
      single: async () => ({ data: run()[0] ?? null, error: null }),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => void) => resolve({ data: run(), error: null }),
    };
    return q;
  };
  return { writes, tables, from: builder };
}

Deno.test('in-person events need a country and city', () => {
  const result = validateGlobalEventInput({ ...base, format: 'in_person' });
  assert(!result.ok && result.reason.includes('country_code and city_name'), 'In-person events without a location must be rejected.');
});

Deno.test('a batch accepts up to 10 events and rejects 11', () => {
  assert(parseEventPayload(JSON.stringify(Array(10).fill(base))).ok, 'Ten events should be accepted.');
  assert(!parseEventPayload(JSON.stringify(Array(11).fill(base))).ok, 'Eleven events should be rejected.');
});

Deno.test('a new event is saved as pending and unverified', async () => {
  const store = createStore();
  const result = await upsertGlobalEvent(store, base);
  assert(result.ok && result.action === 'created', 'A new event should be created.');
  assert(result.status === 'pending' && result.is_verified === false, 'New events must wait for review.');
});

Deno.test('a matching source id updates the existing listing and keeps its link and review state', async () => {
  const store = createStore([{ id: 'e1', slug: 'old-link', status: 'published', is_verified: true, source_identity: 'devpost', source_event_id: 'ai-hack-2027', official_url: 'https://other.example.org' }]);
  const result = await upsertGlobalEvent(store, { ...base, title: 'Global AI Hack (updated)' });
  assert(result.ok && result.action === 'updated', 'A matching source id should update.');
  assert(result.slug === 'old-link' && result.status === 'published', 'The link and live status must be kept.');
  assert(store.tables.global_events.length === 1, 'No duplicate listing should be created.');
});

Deno.test('identifiers pointing at two different listings are rejected', async () => {
  const store = createStore([
    { id: 'e1', slug: 'a', status: 'pending', is_verified: false, source_identity: 'devpost', source_event_id: 'ai-hack-2027', official_url: 'https://x.example.org' },
    { id: 'e2', slug: 'b', status: 'pending', is_verified: false, source_identity: null, source_event_id: null, official_url: base.official_url },
  ]);
  const result = await upsertGlobalEvent(store, base);
  assert(!result.ok, 'Conflicting identifiers must not update either listing.');
  assert(!store.writes.some((w) => w.table === 'global_events'), 'Nothing should be written.');
});

Deno.test('bulk confirm card publishes only upcoming events and keeps callback data short', async () => {
  const { bulkConfirmCard, normalizeBulkSource } = await import('./global_event_review.ts');
  const card = bulkConfirmCard('pub', 'Eventbrite', { total: 10, upcoming: 7, bySource: [] });
  const btn = card.reply_markup!.inline_keyboard[0][0];
  assert(btn.text.includes('7'), 'Publish count must exclude past events.');
  assert(new TextEncoder().encode(btn.callback_data).length <= 64, 'Telegram callback data limit.');
  assert(bulkConfirmCard('pub', '*', { total: 3, upcoming: 0, bySource: [] }).reply_markup === undefined, 'Nothing to publish → no button.');
  assert(normalizeBulkSource('') === '*', 'Empty source means all.');
  assert(normalizeBulkSource('a%b') === null, 'Wildcards rejected.');
});
