import {
  buildPublishedHackathon,
  isAllowedHackathonReviewer,
  parseHackathonPayload,
  upsertAdminHackathon,
  validateHackathonEventData,
} from './hackathon_review.ts';

const validEvent = {
  title: 'Campus AI Buildathon',
  organizer_name: 'North College',
  official_url: 'https://events.example.in/register',
  mode: 'in_person',
  city: 'Pune',
  state: 'Maharashtra',
  registration_deadline: '2027-01-10T18:29:59.000Z',
  event_start_date: '2027-01-20T18:30:00.000Z',
  event_end_date: '2027-01-21T18:29:59.000Z',
  prize_pool_inr: 100000,
  tech_themes: ['AI/ML'],
  short_description: 'Build practical tools for campus communities.',
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) throw new Error(`${message} Expected ${String(expected)}, received ${String(actual)}.`);
}

function createHackathonStore(records: Record<string, unknown>[] = []) {
  const writes: Array<{ action: 'insert' | 'update'; values: Record<string, unknown> }> = [];

  return {
    writes,
    from(_table: string) {
      return {
        select(_columns?: string) {
          const filters: Record<string, unknown> = {};
          const query: Record<string, any> = {};
          query.eq = (column: string, value: unknown) => {
            filters[column] = value;
            return query;
          };
          query.maybeSingle = async () => ({
            data: records.find((record) => Object.entries(filters).every(([key, value]) => record[key] === value)) ?? null,
            error: null,
          });
          query.limit = async (limit: number) => ({
            data: records.filter((record) => Object.entries(filters).every(([key, value]) => record[key] === value)).slice(0, limit),
            error: null,
          });
          return query;
        },
        update(values: Record<string, unknown>) {
          writes.push({ action: 'update', values });
          let requestedId: unknown;
          const query: Record<string, any> = {};
          query.eq = (_column: string, value: unknown) => {
            requestedId = value;
            return query;
          };
          query.select = (_columns: string) => query;
          query.single = async () => {
            const record = records.find((candidate) => candidate.id === requestedId);
            return { data: record ? { slug: record.slug } : null, error: null };
          };
          return query;
        },
        insert(values: Record<string, unknown>) {
          writes.push({ action: 'insert', values });
          const query: Record<string, any> = {};
          query.select = (_columns: string) => query;
          query.single = async () => ({ data: { slug: values.slug }, error: null });
          return query;
        },
      };
    },
  };
}

Deno.test('physical and hybrid events require both city and state', () => {
  const result = validateHackathonEventData({ ...validEvent, state: null });
  if (result.ok || result.reason !== 'In-person and hybrid events need both a city and state.') {
    throw new Error('Expected physical-event location to be required.');
  }
});

Deno.test('review actions are limited to Telegram IDs in the admin allow-list', () => {
  if (!isAllowedHackathonReviewer(2058921150, ['2058921150'])) throw new Error('Allow-listed reviewer was denied.');
  if (isAllowedHackathonReviewer(987654321, ['2058921150'])) throw new Error('Unlisted reviewer was allowed.');
});

Deno.test('approved listings are verified, published, and use stable event data', () => {
  const validation = validateHackathonEventData(validEvent);
  if (!validation.ok) throw new Error(validation.reason);
  const listing = buildPublishedHackathon('d1000000-0000-4000-8000-000000000001', validation.data, '2026-11-30T00:00:00.000Z');
  if (listing.slug !== 'campus-ai-buildathon-d1000000-0000-4000-8000-000000000001') throw new Error('Unexpected generated slug.');
  if (listing.status !== 'published' || listing.is_verified !== true) throw new Error('Approved listing must be public and verified.');
  if (listing.city !== 'Pune' || listing.state !== 'Maharashtra' || listing.prize_pool_inr !== 100000) throw new Error('Event data was not mapped to the published listing.');
});

Deno.test('hackathon JSON intake accepts one event object and normalizes it to a one-item batch', () => {
  const result = parseHackathonPayload(JSON.stringify(validEvent));
  assert(result.ok, 'A valid JSON event should be accepted.');
  assertEqual(result.events.length, 1, 'A single event should produce one batch item.');
  assertEqual(result.events[0].title, validEvent.title, 'The event payload should be retained.');
});

Deno.test('hackathon JSON intake accepts arrays with up to 10 event objects', () => {
  const tenEvents = Array.from({ length: 10 }, (_, index) => ({ ...validEvent, title: `Event ${index + 1}` }));
  const result = parseHackathonPayload(JSON.stringify(tenEvents));
  assert(result.ok, 'A batch of 10 valid event objects should be accepted.');
  assertEqual(result.events.length, 10, 'All 10 events should be retained.');
});

Deno.test('hackathon JSON intake rejects malformed JSON, empty batches, mixed arrays, and batches over 10', () => {
  const malformed = parseHackathonPayload('{"title":');
  assert(!malformed.ok, 'Malformed JSON must be rejected.');
  assert(malformed.reason.includes('not valid JSON'), 'Malformed JSON should explain the parse failure.');

  const empty = parseHackathonPayload('[]');
  assert(!empty.ok, 'An empty batch must be rejected.');
  assert(empty.reason.includes('at least one'), 'An empty batch should explain its minimum size.');

  const mixed = parseHackathonPayload(JSON.stringify([validEvent, null]));
  assert(!mixed.ok, 'Arrays containing non-object events must be rejected.');

  const eleven = parseHackathonPayload(JSON.stringify(Array.from({ length: 11 }, () => validEvent)));
  assert(!eleven.ok, 'A batch over 10 events must be rejected.');
  assert(eleven.reason.includes('at most 10'), 'Oversized batches should explain the limit.');
});

Deno.test('admin upsert rejects missing required fields, invalid identifiers, and missing live dates before writing', async () => {
  const store = createHackathonStore();
  const missingTitle = await upsertAdminHackathon(store, { ...validEvent, title: '  ' });
  assert(!missingTitle.ok, 'An event without a title must be rejected.');
  assert(missingTitle.reason.includes('title'), 'Missing titles should identify the required field.');

  const invalidId = await upsertAdminHackathon(store, { ...validEvent, id: 'not-a-uuid' });
  assert(!invalidId.ok, 'An invalid id must be rejected.');
  assert(invalidId.reason.includes('valid UUID'), 'Invalid ids should identify the expected format.');

  const invalidSlug = await upsertAdminHackathon(store, { ...validEvent, slug: 'Not A Slug' });
  assert(!invalidSlug.ok, 'An invalid slug must be rejected.');
  assert(invalidSlug.reason.includes('lowercase letters'), 'Invalid slugs should identify allowed characters.');

  const missingDates = await upsertAdminHackathon(store, {
    ...validEvent,
    event_start_date: undefined,
    event_end_date: undefined,
  });
  assert(!missingDates.ok, 'A new live listing without both event dates must be rejected.');
  assert(missingDates.reason.includes('Both event_start_date and event_end_date'), 'Missing dates should be explained.');
  assertEqual(store.writes.length, 0, 'Invalid events must not write to the listing table.');
});

Deno.test('admin upsert creates a verified listing with a clean generated slug and normalized fields', async () => {
  const store = createHackathonStore();
  const result = await upsertAdminHackathon(store, {
    ...validEvent,
    title: '  Campus AI Buildathon  ',
    prize_pool_inr: '100000',
  });

  assert(result.ok, 'A valid new event should be created.');
  assertEqual(result.action, 'created', 'A new event should be reported as created.');
  assert(/^campus-ai-buildathon-[0-9a-f-]{36}$/.test(result.slug), 'New events should receive a clean generated slug.');
  assertEqual(store.writes.length, 1, 'A valid new event should create one listing.');
  const inserted = store.writes[0].values;
  assertEqual(inserted.title, 'Campus AI Buildathon', 'Event text should be trimmed.');
  assertEqual(inserted.prize_pool_inr, 100000, 'Numeric prize values supplied as strings should be normalized.');
  assertEqual(inserted.status, 'published', 'Admin-created events should be published.');
  assertEqual(inserted.is_verified, true, 'Admin-created events should be verified.');
});

const existingHackathon = {
  id: 'd1000000-0000-4000-8000-000000000001',
  slug: 'original-campus-ai-slug',
  official_url: validEvent.official_url,
  event_start_date: validEvent.event_start_date,
  event_end_date: validEvent.event_end_date,
  short_description: 'Original short description',
  full_description: 'Original full description',
  tech_themes: ['AI/ML'],
  prize_pool_inr: 75000,
  eligibility_type: 'college_students',
  published_at: '2026-10-01T12:00:00.000Z',
};

for (const identifier of [
  { label: 'id', fields: { id: existingHackathon.id } },
  { label: 'slug', fields: { slug: existingHackathon.slug } },
  { label: 'official_url', fields: {} },
]) {
  Deno.test(`admin upsert matches an existing event by ${identifier.label} and preserves its public URL`, async () => {
    const store = createHackathonStore([existingHackathon]);
    const result = await upsertAdminHackathon(store, {
      title: '  Updated Campus AI Buildathon ',
      organizer_name: 'North College',
      official_url: validEvent.official_url,
      mode: 'in_person',
      city: 'Pune',
      state: 'Maharashtra',
      registration_deadline: '2027-01-15T00:00:00.000Z',
      ...identifier.fields,
    });

    assert(result.ok, `Matching by ${identifier.label} should update the existing event.`);
    assertEqual(result.action, 'updated', 'An existing event should be reported as updated.');
    assertEqual(result.slug, existingHackathon.slug, 'The established public slug must remain unchanged.');
    assertEqual(store.writes.length, 1, 'A matching event should be updated exactly once.');
    assertEqual(store.writes[0].action, 'update', 'A matching event must not be duplicated.');
    assertEqual(store.writes[0].values.published_at, existingHackathon.published_at, 'The original publication date must be preserved.');
    assert(!Object.prototype.hasOwnProperty.call(store.writes[0].values, 'slug'), 'Updates must not replace the established slug.');
    assertEqual(store.writes[0].values.title, 'Updated Campus AI Buildathon', 'Updated text should be normalized.');
  });
}