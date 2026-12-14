/**
 * Agent 2 — Daily Mix curator.
 * Curates (never invents) a 10-question Daily Prelims Drill + 5 flashcards from
 * already-published content, stages the quiz as a draft and sends an approval card.
 */
import { escapeHtml, tgCall } from '../_shared/tg.ts';

const SITE_URL = 'https://www.thebulletinbriefs.in';
const ROTATION = [
  ['polity', 'history', 'constitution'],
  ['economy', 'environment', 'ecology'],
  ['geography', 'science', 'tech'],
  ['international', 'culture', 'art'],
];

type Q = Record<string, any> & { _key: string; _src: string; _subject: string; _recent: boolean; _score: number };

const keyOf = (q: any) => String(q.question ?? '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 160);
const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const istDate = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

async function adminChatId(supabase: any): Promise<number | null> {
  const { data } = await supabase.from('telegram_channel_posts').select('chat_id')
    .not('bot_message_id', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data?.chat_id ?? null;
}

export async function curateDailyMix(supabase: any, opts: { chatId?: number | null; force?: boolean; replaceLogId?: string } = {}) {
  const date = istDate();

  if (!opts.force) {
    const { data: existing } = await supabase.from('daily_mix_logs').select('id, status')
      .eq('curated_date', date).in('status', ['staged', 'published']).limit(1).maybeSingle();
    if (existing) return { skipped: true, reason: `Already ${existing.status} for ${date}`, logId: existing.id };
  }

  // 14-day anti-repetition
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const { data: recentLogs } = await supabase.from('daily_mix_logs').select('question_keys, flashcard_ids')
    .gte('curated_date', since).neq('status', 'shuffled');
  const usedKeys = new Set<string>((recentLogs ?? []).flatMap((l: any) => l.question_keys ?? []));
  const usedCards = new Set<string>((recentLogs ?? []).flatMap((l: any) => l.flashcard_ids ?? []));

  // Pool = approved questions only (zero hallucination)
  const { data: quizzes } = await supabase.from('upsc_quizzes')
    .select('id, title, subject, questions, avg_score, attempt_count, created_at')
    .eq('is_published', true).eq('is_daily_quiz', false).limit(500);

  const cutoff = Date.now() - 3 * 864e5;
  const pool: Q[] = [];
  const seen = new Set<string>();
  for (const qz of quizzes ?? []) {
    for (const q of Array.isArray(qz.questions) ? qz.questions : []) {
      const k = keyOf(q);
      if (!k || seen.has(k) || !Array.isArray(q.options) || q.options.length < 2) continue;
      seen.add(k);
      pool.push({
        ...q, _key: k, _src: qz.id, _subject: String(qz.subject ?? q.topic ?? 'General'),
        _recent: new Date(qz.created_at).getTime() > cutoff,
        _score: qz.attempt_count > 0 ? Number(qz.avg_score ?? 100) : 100,
      });
    }
  }
  const fresh = shuffle(pool.filter((q) => !usedKeys.has(q._key)));
  const picked: Q[] = [];
  const take = (list: Q[], n: number, tag: string) => {
    for (const q of list) { if (picked.length >= 10 || n <= 0) break; if (picked.includes(q)) continue; q._bucket = tag; picked.push(q); n--; }
  };
  const dayIdx = Math.floor(Date.now() / 864e5) % ROTATION.length;
  const theme = ROTATION[dayIdx];
  const isTheme = (q: Q) => theme.some((t) => `${q._subject} ${q.topic ?? ''}`.toLowerCase().includes(t));

  take(fresh.filter((q) => q._recent), 4, 'Current Affairs');
  take(fresh.filter((q) => !q._recent && isTheme(q)), 4, 'Static GS');
  take(fresh.filter((q) => !q._recent).sort((a, b) => a._score - b._score), 2, 'Recovery Drill');
  take(fresh, 10, 'Backfill');
  let repeated = 0;
  if (picked.length < 10) { // graceful degradation: allow older repeats
    const before = picked.length;
    take(shuffle(pool.filter((q) => usedKeys.has(q._key))), 10, 'Revision (repeat)');
    repeated = picked.length - before;
  }
  if (picked.length < 5) return { skipped: true, reason: `Only ${picked.length} approved questions available — not enough for a drill.` };

  // Flashcards: reuse published cards, avoid last 14 days
  const { data: cards } = await supabase.from('upsc_flashcards').select('id, title, subject')
    .eq('is_published', true).limit(300);
  const cardPick = shuffle((cards ?? []).filter((c: any) => !usedCards.has(c.id))).slice(0, 5);
  if (cardPick.length < 5) cardPick.push(...shuffle((cards ?? []).filter((c: any) => !cardPick.includes(c))).slice(0, 5 - cardPick.length));

  const questions = picked.map((q, i) => {
    const { _key, _src, _subject, _recent, _score, _bucket, ...clean } = q;
    return { ...clean, id: `d${i + 1}` };
  });

  const { data: quiz, error } = await supabase.from('upsc_quizzes').insert({
    title: `Daily Prelims Drill — ${date}`,
    description: `${questions.length} curated UPSC Prelims questions + ${cardPick.length} revision flashcards.`,
    category: 'daily', subject: 'Mixed', difficulty: 'medium',
    duration_minutes: questions.length * 1.2 | 0 || 12, total_marks: questions.length * 2,
    negative_marking: 0.66, questions, is_daily_quiz: true, quiz_date: date, is_published: false,
  }).select('id').single();
  if (error) throw new Error(`stage quiz failed: ${error.message}`);

  const buckets: Record<string, number> = {};
  const subjects: Record<string, number> = {};
  for (const q of picked) { buckets[q._bucket] = (buckets[q._bucket] ?? 0) + 1; subjects[q._subject] = (subjects[q._subject] ?? 0) + 1; }

  const chatId = opts.chatId ?? (await adminChatId(supabase));
  const { data: log, error: logErr } = await supabase.from('daily_mix_logs').insert({
    curated_date: date, quiz_id: quiz.id, flashcard_ids: cardPick.map((c: any) => c.id),
    question_keys: picked.map((q) => q._key), breakdown: { buckets, subjects, repeated, theme },
    status: 'staged', chat_id: chatId,
  }).select('id').single();
  if (logErr) throw new Error(`log failed: ${logErr.message}`);

  if (opts.replaceLogId) {
    const { data: old } = await supabase.from('daily_mix_logs').select('quiz_id').eq('id', opts.replaceLogId).maybeSingle();
    if (old?.quiz_id) await supabase.from('upsc_quizzes').delete().eq('id', old.quiz_id).eq('is_published', false);
    await supabase.from('daily_mix_logs').update({ status: 'shuffled', quiz_id: null }).eq('id', opts.replaceLogId);
  }

  if (chatId) {
    const text = [
      `🎯 <b>Daily Prelims Drill — ${date}</b>`,
      ``,
      `📦 ${questions.length} questions + ${cardPick.length} flashcards`,
      ...Object.entries(buckets).map(([k, v]) => `• ${escapeHtml(k)}: ${v}`),
      `📚 ${Object.entries(subjects).map(([k, v]) => `${escapeHtml(k)} ${v}`).join(' · ')}`,
      `⚖️ Negative marking: −0.66`,
      repeated ? `⚠️ ${repeated} repeat(s) — not enough fresh questions` : '',
      ``,
      `🟡 Saved as draft — not public yet.`,
    ].filter((l) => l !== '').join('\n');
    const sent = await tgCall('sendMessage', {
      chat_id: chatId, text, parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [
        [{ text: '✅ Publish Live', callback_data: `mix_pub:${log.id}` }, { text: '🔀 Re-Shuffle', callback_data: `mix_shf:${log.id}` }],
        [{ text: '👁️ View 10 Questions', callback_data: `mix_view:${log.id}` }],
      ] },
    });
    if (sent?.message_id) await supabase.from('daily_mix_logs').update({ bot_message_id: sent.message_id }).eq('id', log.id);
  }
  return { ok: true, logId: log.id, quizId: quiz.id, count: questions.length };
}

export async function handleMixCallback(supabase: any, action: string, logId: string, cq: any): Promise<string> {
  const { data: log } = await supabase.from('daily_mix_logs').select('*').eq('id', logId).maybeSingle();
  if (!log || log.status !== 'staged') return 'This drill was already handled.';
  const chatId = cq.message?.chat?.id;
  const msgId = cq.message?.message_id;

  if (action === 'mix_view') {
    const { data: quiz } = await supabase.from('upsc_quizzes').select('questions').eq('id', log.quiz_id).maybeSingle();
    const lines = (quiz?.questions ?? []).map((q: any, i: number) =>
      `${i + 1}. ${escapeHtml(String(q.question).slice(0, 220))}\n   ✔ ${escapeHtml(String(q.options?.[q.correct_answer] ?? '?'))}`);
    await tgCall('sendMessage', { chat_id: chatId, text: lines.join('\n\n').slice(0, 4000) || 'No questions.', parse_mode: 'HTML' });
    return 'Questions sent';
  }

  if (action === 'mix_shf') {
    const res = await curateDailyMix(supabase, { chatId, force: true, replaceLogId: logId });
    if (msgId) await tgCall('editMessageText', { chat_id: chatId, message_id: msgId, text: '🔀 Re-shuffled — see the new card below.' });
    return res.ok ? 'Re-shuffled' : `Could not re-shuffle: ${res.reason}`;
  }

  // mix_pub
  const { error } = await supabase.from('upsc_quizzes').update({ is_published: true }).eq('id', log.quiz_id);
  if (error) return 'Publishing failed.';
  if (log.flashcard_ids?.length) await supabase.from('upsc_flashcards').update({ is_published: true }).in('id', log.flashcard_ids);
  await supabase.from('daily_mix_logs').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', logId);
  const time = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(11, 16);
  if (msgId) await tgCall('editMessageText', {
    chat_id: chatId, message_id: msgId, disable_web_page_preview: true,
    text: `✅ Daily Prelims Drill published live at ${time} IST\n🔗 ${SITE_URL}/upscbriefs/quiz/${log.quiz_id}`,
  });
  return 'Published ✅';
}
