/**
 * Shared Telegram + AI helpers for the UPSC Briefs autopilot pipeline.
 * All calls go through the Lovable connector gateway (never the raw bot token).
 */

import { aiKey, connectorKey } from './connector_keys.ts';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/telegram';

export function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`${name} is not configured`);
  return v;
}

export async function deriveSecret(connectionKey: string): Promise<string> {
  const data = new TextEncoder().encode(`telegram-webhook:${connectionKey}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function safeEqual(a: string | null, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function tgHeaders() {
  return {
    Authorization: `Bearer ${await connectorKey('lovable')}`,
    'X-Connection-Api-Key': await connectorKey('telegram'),
    'Content-Type': 'application/json',
  };
}

/** Raw BotFather token stored in TELEGRAM_API_KEY → talk to Telegram directly. */
function rawUpscToken(): string | null {
  const t = Deno.env.get('TELEGRAM_API_KEY') ?? '';
  return /^\d+:[A-Za-z0-9_-]+$/.test(t) ? t : null;
}

export async function tgCall(method: string, body: Record<string, unknown>) {
  const raw = rawUpscToken();
  const res = raw
    ? await fetch(`https://api.telegram.org/bot${raw}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    : await fetch(`${GATEWAY_URL}/${method}`, {
        method: 'POST',
        headers: await tgHeaders(),
        body: JSON.stringify(body),
      });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Telegram ${method} failed [${res.status}]: ${text}`);
    return null;
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed?.ok === false) {
      console.error(`Telegram ${method} rejected: ${text}`);
      return null;
    }
    return parsed?.result ?? null;
  } catch {
    return null;
  }
}

/** Downloads a Telegram file (photo / document) through the gateway. */
export async function downloadTelegramFile(
  fileId: string,
): Promise<{ bytes: Uint8Array; path: string } | null> {
  const info = await tgCall('getFile', { file_id: fileId });
  const filePath: string | undefined = info?.file_path;
  if (!filePath) return null;

  const raw = rawUpscToken();
  const res = raw
    ? await fetch(`https://api.telegram.org/file/bot${raw}/${filePath}`)
    : await fetch(`${GATEWAY_URL}/file/${filePath}`, {
        headers: {
          Authorization: `Bearer ${await connectorKey('lovable')}`,
          'X-Connection-Api-Key': await connectorKey('telegram'),
        },
      });
  if (!res.ok) {
    console.error(`Telegram file download failed [${res.status}]`);
    return null;
  }
  return { bytes: new Uint8Array(await res.arrayBuffer()), path: filePath };
}

export type Attachment = { mime: string; b64: string };

/** Converts bytes to base64 without blowing the call stack on large files. */
export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

const AI_MODEL = 'google/gemini-2.5-flash';

/**
 * Streams the Lovable AI gateway (Gemini 2.5 Flash) and returns the full output text.
 * Optional attachments (PNG/JPG images or PDFs) are sent inline so the model can
 * read questions, infographics and scanned material directly.
 */
export async function generateText(
  instructions: string,
  input: string,
  attachments: Attachment[] = [],
): Promise<string> {
  const content: Record<string, unknown>[] = [{ type: 'text', text: input }];
  for (const a of attachments) {
    content.push({
      type: 'image_url',
      image_url: { url: `data:${a.mime};base64,${a.b64}` },
    });
  }

  const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await aiKey()}`,
      'X-Lovable-AIG-SDK': 'fetch',
    },
    body: JSON.stringify({
      model: AI_MODEL,
      stream: true,
      messages: [
        { role: 'system', content: instructions },
        { role: 'user', content },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AI gateway ${res.status}: ${body}`);
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let out = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const evt = JSON.parse(payload);
        const delta = evt?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string') out += delta;
      } catch {
        // partial SSE line
      }
    }
  }
  return out;
}

/** Escape raw control chars inside strings and close any truncated strings/brackets. */
function repairJson(s: string): string {
  let out = '';
  const stack: string[] = [];
  let inStr = false;
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) { out += c; esc = false; continue; }
      if (c === '\\') { out += c; esc = true; continue; }
      if (c === '"') {
        // Treat as closing only if followed by a structural char; otherwise it's an unescaped inner quote.
        const rest = s.slice(i + 1).match(/^\s*(.)/);
        const nxt = rest ? rest[1] : '';
        if (!nxt || ',:}]'.includes(nxt)) { inStr = false; out += c; } else { out += '\\"'; }
        continue;
      }
      if (c === '\n') { out += '\\n'; continue; }
      if (c === '\r') { out += '\\r'; continue; }
      if (c === '\t') { out += '\\t'; continue; }
      out += c;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') stack.pop();
    out += c;
  }
  if (esc) out = out.slice(0, -1);
  if (inStr) out += '"';
  out = out.replace(/[,:\s]+$/, '');
  while (stack.length) out += stack.pop();
  return out.replace(/,\s*([}\]])/g, '$1');
}

export function parseJsonBlock(text: string): Record<string, any> | null {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  if (start === -1) return null;
  const end = cleaned.lastIndexOf('}');
  const candidates = [cleaned, end > start ? cleaned.slice(start, end + 1) : '', cleaned.slice(start)];
  for (const c of candidates) {
    if (!c) continue;
    try { return JSON.parse(c); } catch { /* next */ }
    try { return JSON.parse(repairJson(c)); } catch { /* next */ }
  }
  return null;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 90);
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
