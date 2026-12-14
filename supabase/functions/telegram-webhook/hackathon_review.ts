import { adminTelegramIds, bulletinToken } from '../_shared/connector_keys.ts';

const ADMIN_CHAT_ID = '2058921150';
const SITE_URL = 'https://www.thebulletinbriefs.in';
const VALID_MODES = ['online', 'in_person', 'hybrid'] as const;

export type HackathonEventData = {
  title: string;
  organizer_name: string;
  official_url: string;
  mode: (typeof VALID_MODES)[number];
  city: string | null;
  state: string | null;
  registration_deadline: string;
  event_start_date: string | null;
  event_end_date: string | null;
  prize_pool_inr: number | null;
  tech_themes: string[];
  short_description: string;
  full_description: string;
  eligibility_type: 'students_only' | 'college_students' | 'open_to_all' | 'beginners' | 'other';
};

type ValidationOptions = {
  allowEmptyDescription?: boolean;
  allowMissingEventDates?: boolean;
};

type ValidationResult =
  | { ok: true; data: HackathonEventData }
  | { ok: false; reason: string };

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function validDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function validHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function validateHackathonEventData(value: unknown, options: ValidationOptions = {}): ValidationResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, reason: 'Event details are missing.' };
  }

  const raw = value as Record<string, unknown>;
  const title = cleanText(raw.title, 180);
  const organizerName = cleanText(raw.organizer_name, 180);
  const officialUrl = validHttpUrl(raw.official_url);
  const mode = VALID_MODES.find((candidate) => candidate === raw.mode);
  const registrationDeadline = validDate(raw.registration_deadline);
  const eventStartDate = raw.event_start_date ? validDate(raw.event_start_date) : null;
  const eventEndDate = raw.event_end_date ? validDate(raw.event_end_date) : null;
  const city = cleanText(raw.city, 120) || null;
  const state = cleanText(raw.state, 120) || null;
  const shortDescription = cleanText(raw.short_description, 1200);
  const fullDescription = cleanText(raw.full_description, 10000);
  const rawPrize = raw.prize_pool_inr;
  const prize = rawPrize === null || rawPrize === '' || rawPrize === undefined
    ? null
    : typeof rawPrize === 'number' || typeof rawPrize === 'string' ? Number(rawPrize) : Number.NaN;
  const eligibilityTypes = ['students_only', 'college_students', 'open_to_all', 'beginners', 'other'] as const;
  const eligibilityType = raw.eligibility_type === undefined
    ? 'open_to_all'
    : eligibilityTypes.find((candidate) => candidate === raw.eligibility_type);
  const hasThemes = Object.prototype.hasOwnProperty.call(raw, 'tech_themes');
  const themes = Array.isArray(raw.tech_themes)
    ? raw.tech_themes.filter((theme): theme is string => typeof theme === 'string').map((theme) => theme.trim()).filter(Boolean).slice(0, 12)
    : [];

  if (!title) return { ok: false, reason: 'A hackathon title is required.' };
  if (!organizerName) return { ok: false, reason: 'An organizer name is required.' };
  if (!officialUrl) return { ok: false, reason: 'The official registration link must be a valid HTTP or HTTPS link.' };
  if (!mode) return { ok: false, reason: 'Choose a valid event format.' };
  if (!registrationDeadline) return { ok: false, reason: 'A valid registration deadline is required.' };
  if (raw.event_start_date !== undefined && raw.event_start_date !== null && !eventStartDate) {
    return { ok: false, reason: 'event_start_date must be a valid ISO date.' };
  }
  if (raw.event_end_date !== undefined && raw.event_end_date !== null && !eventEndDate) {
    return { ok: false, reason: 'event_end_date must be a valid ISO date.' };
  }
  if (!options.allowMissingEventDates && !eventStartDate && !eventEndDate) {
    return { ok: false, reason: 'At least one event date is required.' };
  }
  if (eventStartDate && eventEndDate && Date.parse(eventEndDate) < Date.parse(eventStartDate)) {
    return { ok: false, reason: 'The event end date cannot be before its start date.' };
  }
  if (mode !== 'online' && (!city || !state)) return { ok: false, reason: 'In-person and hybrid events need both a city and state.' };
  if (!options.allowEmptyDescription && !shortDescription && !fullDescription) {
    return { ok: false, reason: 'A short or full event description is required.' };
  }
  if (prize !== null && (!Number.isFinite(prize) || prize < 0)) return { ok: false, reason: 'The prize pool must be zero or more.' };
  if (raw.eligibility_type !== undefined && !eligibilityType) {
    return { ok: false, reason: 'eligibility_type must be students_only, college_students, open_to_all, beginners, or other.' };
  }
  if (hasThemes && (!Array.isArray(raw.tech_themes) || raw.tech_themes.some((theme) => typeof theme !== 'string'))) {
    return { ok: false, reason: 'tech_themes must be a list of text values.' };
  }

  return {
    ok: true,
    data: {
      title,
      organizer_name: organizerName,
      official_url: officialUrl,
      mode,
      city: mode === 'online' ? null : city,
      state: mode === 'online' ? null : state,
      registration_deadline: registrationDeadline,
      event_start_date: eventStartDate,
      event_end_date: eventEndDate,
      prize_pool_inr: prize,
      tech_themes: themes,
      short_description: shortDescription || fullDescription.slice(0, 1200),
      full_description: fullDescription || shortDescription,
      eligibility_type: eligibilityType ?? 'open_to_all',
    },
  };
}

export function isAllowedHackathonReviewer(userId: unknown, allowList: string[]): boolean {
  return typeof userId === 'number' || typeof userId === 'string'
    ? allowList.includes(String(userId))
    : false;
}

export function buildPublishedHackathon(
  id: string,
  event: HackathonEventData,
  publishedAt: string,
  sourcePlatform = 'community_submission',
) {
  const titleSlug = event.title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100) || 'hackathon';
  const slug = `${titleSlug}-${id}`;
  const citySlug = event.city?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ?? null;
  const stateSlug = event.state?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ?? null;

  return {
    slug,
    title: event.title,
    short_description: event.short_description,
    full_description: event.full_description || event.short_description,
    organizer_name: event.organizer_name,
    organizer_type: 'other',
    source_platform: sourcePlatform,
    source_url: event.official_url,
    official_url: event.official_url,
    registration_deadline: event.registration_deadline,
    event_start_date: event.event_start_date,
    event_end_date: event.event_end_date,
    mode: event.mode,
    city: event.city,
    city_slug: citySlug,
    state: event.state,
    state_slug: stateSlug,
    tech_themes: event.tech_themes,
    tech_stack: [],
    eligibility_type: event.eligibility_type,
    prize_pool_inr: event.prize_pool_inr,
    status: 'published',
    is_verified: true,
    verified_at: publishedAt,
    published_at: publishedAt,
  };
}

export function parseHackathonPayload(text: string): { ok: true; events: Record<string, unknown>[] } | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'The hackathon details are not valid JSON. Send one JSON object or an array of event objects.' };
  }

  const events = Array.isArray(parsed) ? parsed : [parsed];
  if (!events.length) return { ok: false, reason: 'The JSON array must contain at least one event.' };
  if (events.length > 10) return { ok: false, reason: 'Send at most 10 events in one message.' };
  if (events.some((event) => !event || typeof event !== 'object' || Array.isArray(event))) {
    return { ok: false, reason: 'Send a JSON object or an array containing only event objects.' };
  }
  return { ok: true, events: events as Record<string, unknown>[] };
}

type AdminHackathonResult =
  | { ok: true; action: 'created' | 'updated'; event: HackathonEventData; slug: string }
  | { ok: false; reason: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function upsertAdminHackathon(supabase: any, value: unknown): Promise<AdminHackathonResult> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, reason: 'Each event must be a JSON object.' };
  }

  const raw = value as Record<string, unknown>;
  const parsed = validateHackathonEventData(raw, { allowEmptyDescription: true, allowMissingEventDates: true });
  if (!parsed.ok) return parsed;

  const requestedId = typeof raw.id === 'string' ? raw.id.trim() : '';
  const requestedSlug = typeof raw.slug === 'string' ? raw.slug.trim() : '';
  if (raw.id !== undefined && requestedId && !UUID_PATTERN.test(requestedId)) {
    return { ok: false, reason: 'id must be a valid UUID when supplied.' };
  }
  if (raw.slug !== undefined && requestedSlug && (requestedSlug.length > 120 || !SLUG_PATTERN.test(requestedSlug))) {
    return { ok: false, reason: 'slug must contain lowercase letters, numbers, and hyphens only.' };
  }

  const matches = new Map<string, any>();
  const columns = 'id, slug, official_url, event_start_date, event_end_date, short_description, full_description, tech_themes, prize_pool_inr, eligibility_type, published_at';
  if (requestedId) {
    const { data, error } = await supabase.from('hackathons').select(columns).eq('id', requestedId).maybeSingle();
    if (error) return { ok: false, reason: 'Could not look up the event by id.' };
    if (data) matches.set(data.id, data);
  }
  if (requestedSlug) {
    const { data, error } = await supabase.from('hackathons').select(columns).eq('slug', requestedSlug).maybeSingle();
    if (error) return { ok: false, reason: 'Could not look up the event by slug.' };
    if (data) matches.set(data.id, data);
  }

  const { data: urlMatches, error: urlError } = await supabase.from('hackathons')
    .select(columns).eq('official_url', parsed.data.official_url).limit(2);
  if (urlError) return { ok: false, reason: 'Could not look up the event by official_url.' };
  if ((urlMatches ?? []).length > 1) return { ok: false, reason: 'More than one listing uses this official_url; please identify the correct listing by id or slug.' };
  for (const match of urlMatches ?? []) matches.set(match.id, match);
  if (matches.size > 1) return { ok: false, reason: 'The supplied id, slug, and official_url point to different listings. Use identifiers for the same event.' };

  const existing = matches.values().next().value as any | undefined;
  const event = parsed.data;
  const has = (key: string) => Object.prototype.hasOwnProperty.call(raw, key);
  const eventStartDate = has('event_start_date') ? event.event_start_date : existing?.event_start_date ?? null;
  const eventEndDate = has('event_end_date') ? event.event_end_date : existing?.event_end_date ?? null;
  if (!eventStartDate || !eventEndDate) {
    return { ok: false, reason: 'Both event_start_date and event_end_date are required for a live listing.' };
  }
  if (Date.parse(eventEndDate) < Date.parse(eventStartDate)) {
    return { ok: false, reason: 'The event end date cannot be before its start date.' };
  }

  const now = new Date().toISOString();
  const publishedAt = existing?.published_at ?? now;
  const listingData = buildPublishedHackathon(existing?.id ?? (requestedId || crypto.randomUUID()), {
    ...event,
    event_start_date: eventStartDate,
    event_end_date: eventEndDate,
    short_description: has('short_description') || has('full_description')
      ? event.short_description
      : existing?.short_description ?? event.short_description,
    full_description: has('full_description')
      ? event.full_description
      : has('short_description')
      ? existing?.full_description || event.full_description
      : existing?.full_description ?? event.full_description,
    tech_themes: has('tech_themes') ? event.tech_themes : existing?.tech_themes ?? event.tech_themes,
    prize_pool_inr: has('prize_pool_inr') ? event.prize_pool_inr : existing?.prize_pool_inr ?? event.prize_pool_inr,
    eligibility_type: has('eligibility_type') ? event.eligibility_type : existing?.eligibility_type ?? event.eligibility_type,
  }, publishedAt, 'telegram_admin');

  if (existing) {
    const update: Record<string, unknown> = {
      title: listingData.title,
      organizer_name: listingData.organizer_name,
      official_url: listingData.official_url,
      source_url: listingData.source_url,
      source_platform: listingData.source_platform,
      registration_deadline: listingData.registration_deadline,
      event_start_date: listingData.event_start_date,
      event_end_date: listingData.event_end_date,
      mode: listingData.mode,
      city: listingData.city,
      city_slug: listingData.city_slug,
      state: listingData.state,
      state_slug: listingData.state_slug,
      status: 'published',
      is_verified: true,
      verified_at: now,
      published_at: publishedAt,
    };
    if (has('short_description') || has('full_description')) update.short_description = listingData.short_description;
    if (has('full_description') || (has('short_description') && !existing.full_description)) {
      update.full_description = listingData.full_description;
    }
    if (has('tech_themes')) update.tech_themes = listingData.tech_themes;
    if (has('prize_pool_inr')) update.prize_pool_inr = listingData.prize_pool_inr;
    if (has('eligibility_type')) update.eligibility_type = listingData.eligibility_type;

    const { data, error } = await supabase.from('hackathons').update(update).eq('id', existing.id).select('slug').single();
    if (error || !data) {
      console.error('Admin hackathon update failed:', error?.message);
      return { ok: false, reason: 'The event could not be updated. Check that the supplied details meet the listing requirements.' };
    }
    return { ok: true, action: 'updated', event: { ...event, event_start_date: eventStartDate, event_end_date: eventEndDate }, slug: data.slug };
  }

  const id = requestedId || crypto.randomUUID();
  const insert = { ...listingData, id, slug: listingData.slug };
  if (requestedSlug) insert.slug = requestedSlug;
  const { data, error } = await supabase.from('hackathons').insert(insert).select('slug').single();
  if (error || !data) {
    console.error('Admin hackathon insert failed:', error?.message);
    return { ok: false, reason: 'The event could not be created. Check that the supplied details meet the listing requirements.' };
  }
  return { ok: true, action: 'created', event: { ...event, event_start_date: eventStartDate, event_end_date: eventEndDate }, slug: data.slug };
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character);
}

function displayDate(value: string | null): string {
  if (!value) return 'Not provided';
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(value));
}

async function telegram(method: string, body: Record<string, unknown>) {
  const token = await bulletinToken();
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true) {
    console.error(`Hackathon Telegram ${method} failed [${response.status}]:`, JSON.stringify(result));
    return null;
  }
  return result.result ?? null;
}

export async function notifyHackathonSubmission(supabase: any, submissionId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) {
    return { status: 400, body: { ok: false, error: 'Invalid submission.' } };
  }

  const { data: submission, error: readError } = await supabase
    .from('hackathon_submissions')
    .select('id, status, event_data, submitted_by_name, submitted_by_email, submitted_by_role, organizer_name, official_url, telegram_notification_status')
    .eq('id', submissionId)
    .maybeSingle();

  if (readError) return { status: 500, body: { ok: false, error: 'Could not load the submission.' } };
  if (!submission) return { status: 404, body: { ok: false, error: 'Submission not found.' } };
  if (submission.status !== 'pending') return { status: 409, body: { ok: false, error: 'This submission is no longer pending.' } };
  if (submission.telegram_notification_status === 'sent') return { status: 200, body: { ok: true, alreadySent: true } };

  const { data: claimed, error: claimError } = await supabase
    .from('hackathon_submissions')
    .update({ telegram_notification_status: 'sending' })
    .eq('id', submissionId)
    .eq('status', 'pending')
    .in('telegram_notification_status', ['pending', 'failed'])
    .select('id')
    .maybeSingle();

  if (claimError) return { status: 500, body: { ok: false, error: 'Could not prepare the review notice.' } };
  if (!claimed) {
    const { data: latest } = await supabase.from('hackathon_submissions')
      .select('telegram_notification_status').eq('id', submissionId).maybeSingle();
    return latest?.telegram_notification_status === 'sent'
      ? { status: 200, body: { ok: true, alreadySent: true } }
      : { status: 409, body: { ok: false, error: 'A review notice is already being sent.' } };
  }

  const parsed = validateHackathonEventData(submission.event_data);
  const event = parsed.ok ? parsed.data : null;
  const rawEvent = submission.event_data && typeof submission.event_data === 'object' ? submission.event_data as Record<string, unknown> : {};
  const title = event?.title ?? cleanText(rawEvent.title, 180) ?? 'Hackathon submission';
  const modeLabel = event?.mode === 'in_person' ? 'In-person' : event?.mode === 'hybrid' ? 'Hybrid' : 'Online';
  const location = event?.mode === 'online' ? 'Online' : [event?.city ?? rawEvent.city, event?.state ?? rawEvent.state].filter(Boolean).join(', ') || 'Not provided';
  const themes = event?.tech_themes ?? (Array.isArray(rawEvent.tech_themes) ? rawEvent.tech_themes : []);
  const prize = event?.prize_pool_inr ?? rawEvent.prize_pool_inr;
  const message = [
    '<b>🎪 New hackathon submission</b>',
    '',
    `<b>Title:</b> ${escapeHtml(title)}`,
    `<b>Organizer:</b> ${escapeHtml(submission.organizer_name)}`,
    `<b>Format:</b> ${escapeHtml(modeLabel)} · ${escapeHtml(location)}`,
    `<b>Registration deadline:</b> ${escapeHtml(displayDate(event?.registration_deadline ?? null))}`,
    `<b>Event dates:</b> ${escapeHtml(displayDate(event?.event_start_date ?? null))} – ${escapeHtml(displayDate(event?.event_end_date ?? null))}`,
    `<b>Prize pool:</b> ${prize === null || prize === undefined || prize === '' ? 'Not provided' : `₹${escapeHtml(Number(prize).toLocaleString('en-IN'))}`}`,
    `<b>Themes:</b> ${escapeHtml(Array.isArray(themes) ? themes.join(', ') : 'Not provided')}`,
    `<b>Brief:</b> ${escapeHtml(event?.short_description ?? rawEvent.short_description ?? 'Not provided')}`,
    '',
    `<b>Submitted by:</b> ${escapeHtml(submission.submitted_by_name)} (${escapeHtml(submission.submitted_by_role ?? 'Role not provided')})`,
    `<b>Email:</b> ${escapeHtml(submission.submitted_by_email)}`,
    `<b>Official registration:</b> <a href="${escapeHtml(submission.official_url)}">Open official link</a>`,
    parsed.ok ? '' : `<b>Review note:</b> ${escapeHtml(parsed.reason)}`,
  ].filter(Boolean).join('\n');

  try {
    const sent = await telegram('sendMessage', {
      chat_id: ADMIN_CHAT_ID,
      text: message,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[
          { text: '✅ Approve & Publish', callback_data: `hkpub:${submissionId}` },
          { text: '❌ Reject', callback_data: `hkrej:${submissionId}` },
        ]],
      },
    });

    if (!sent?.message_id) throw new Error('Telegram did not confirm delivery.');
    const { error: saveError } = await supabase.from('hackathon_submissions').update({
      telegram_notification_status: 'sent',
      telegram_message_id: sent.message_id,
    }).eq('id', submissionId);
    if (saveError) console.error('Could not save hackathon Telegram message reference:', saveError.message);
    return { status: 200, body: { ok: true } };
  } catch (error) {
    console.error('Hackathon submission notification failed:', error);
    await supabase.from('hackathon_submissions')
      .update({ telegram_notification_status: 'failed' }).eq('id', submissionId).eq('telegram_notification_status', 'sending');
    return { status: 502, body: { ok: false, error: 'The review notice could not be sent.' } };
  }
}

export async function handleHackathonReviewCallback(supabase: any, callback: any): Promise<boolean> {
  const match = String(callback?.data ?? '').match(/^hk(pub|rej):([0-9a-f-]{36})$/i);
  if (!match) return false;

  const action = match[1];
  const submissionId = match[2];
  const answer = (text: string, showAlert = false) => telegram('answerCallbackQuery', {
    callback_query_id: callback.id,
    text,
    show_alert: showAlert,
  });

  if (!isAllowedHackathonReviewer(callback.from?.id, await adminTelegramIds())) {
    await answer('You are not allowed to review hackathon submissions.', true);
    return true;
  }

  const { data: submission, error: readError } = await supabase.from('hackathon_submissions')
    .select('*').eq('id', submissionId).maybeSingle();
  if (readError || !submission) {
    await answer('This submission could not be found.', true);
    return true;
  }
  if (submission.status !== 'pending') {
    await answer('This submission has already been reviewed.', true);
    return true;
  }

  const editMessage = async (text: string) => {
    const chatId = callback.message?.chat?.id;
    const messageId = callback.message?.message_id;
    if (chatId && messageId) await telegram('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [] },
    });
  };

  if (action === 'rej') {
    const { data: updated, error } = await supabase.from('hackathon_submissions')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString(), review_notes: 'Declined in Telegram review.' })
      .eq('id', submissionId).eq('status', 'pending').select('id').maybeSingle();
    if (error || !updated) {
      await answer('Could not reject this submission. Please try again.', true);
      return true;
    }
    await editMessage(`❌ <b>Submission declined</b>\n\n${escapeHtml(submission.organizer_name)} — ${escapeHtml(submission.event_data?.title ?? 'Hackathon event')}`);
    await answer('Submission rejected.');
    return true;
  }

  const parsed = validateHackathonEventData(submission.event_data);
  if (!parsed.ok) {
    await answer(`Cannot publish: ${parsed.reason}`, true);
    return true;
  }

  const { data: existing, error: duplicateError } = await supabase.from('hackathons')
    .select('id, slug, status, is_verified').eq('official_url', parsed.data.official_url).maybeSingle();
  if (duplicateError) {
    await answer('Could not check for an existing listing.', true);
    return true;
  }
  if (existing && !(existing.status === 'published' && existing.is_verified)) {
    await answer('An unverified listing already uses this official link. Please review it first.', true);
    return true;
  }

  let liveSlug = existing?.slug ?? null;
  if (!existing) {
    const publishedAt = new Date().toISOString();
    const listing = buildPublishedHackathon(submissionId, parsed.data, publishedAt);
    const { data: created, error } = await supabase.from('hackathons')
      .insert(listing).select('slug').single();
    if (error || !created) {
      console.error('Hackathon publish failed:', error?.message);
      await answer('Publishing failed. The submission is still pending.', true);
      return true;
    }
    liveSlug = created.slug;
  }

  const { data: updated, error: updateError } = await supabase.from('hackathon_submissions')
    .update({ status: 'approved', reviewed_at: new Date().toISOString(), review_notes: `Published as /hackathons/${liveSlug}` })
    .eq('id', submissionId).eq('status', 'pending').select('id').maybeSingle();
  if (updateError || !updated) {
    await answer('The event is live, but the review status could not be updated. Please check the admin queue.', true);
    return true;
  }

  const liveUrl = `${SITE_URL}/hackathons/${liveSlug}`;
  await editMessage(`✅ <b>Approved & published</b>\n\n${escapeHtml(parsed.data.title)}\n<a href="${escapeHtml(liveUrl)}">View the live listing</a>`);
  await answer('Hackathon published.');
  return true;
}