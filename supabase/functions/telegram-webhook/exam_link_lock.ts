/** Ordered list of internal links (href + anchor text) — used to prove they are untouched. */
export function internalLinkSignature(html: string): string[] {
  const out: string[] = [];
  const re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(String(html ?? '')))) {
    const href = m[1].trim();
    if (href.startsWith('#')) continue;
    const internal = href.startsWith('/') || /^https?:\/\/(www\.)?thebulletinbriefs\.in/i.test(href);
    if (!internal) continue;
    out.push(`${href.replace(/^https?:\/\/(www\.)?thebulletinbriefs\.in/i, '')}|${m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()}`);
  }
  return out;
}

export function sameInternalLinks(a: string, b: string): boolean {
  const x = internalLinkSignature(a), y = internalLinkSignature(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

