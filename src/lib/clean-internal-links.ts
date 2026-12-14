/**
 * Strip AI-generated placeholder links (`[INTERNAL:slug]`, `[DOWNLOAD:slug]`,
 * `[LINK:...]`, `[internal-link-placeholder]`) that were never resolved before
 * publish.
 *
 * These used to be rewritten into `/article/<slug>` hrefs, which produced
 * thousands of dead URLs that Google crawled and reported as "Soft 404" /
 * "Crawled - currently not indexed". We now unwrap them into plain text
 * instead, so no new dead link is ever emitted.
 *
 * Idempotent. Safe to run on every render.
 */
const PLACEHOLDER_TOKEN = /\[(?:[A-Z_]+:[^\]\n\r]*|internal-link-placeholder)\]/gi;

export function cleanInternalLinks(html: string | null | undefined): string {
  if (!html) return "";
  return (
    html
      // <a href="[INTERNAL:foo]">Label</a>  ->  Label
      .replace(
        /<a\b[^>]*href=(?:(['"])\s*(?:\[[^\]]*\]|%5B[^%]*%5D)\s*\1|\[[^\]\s>]*\])[^>]*>([\s\S]*?)<\/a>/gi,
        (_m, _q, label: string) => label
      )
      // Any leftover bare placeholder token in the text.
      .replace(PLACEHOLDER_TOKEN, "")
  );
}
