/** The one public address of the site: always https and www. */
export const SITE_URL = "https://www.thebulletinbriefs.in";
export const DEFAULT_SHARE_IMAGE = `${SITE_URL}/og-image.jpg`;

/** Self-referencing canonical for a path on this site (no query, hash or trailing slash). */
export function canonicalForPath(pathname: string): string {
  const clean = (pathname || "/").split("?")[0].split("#")[0].replace(/\/+$/, "");
  return clean ? `${SITE_URL}${clean.startsWith("/") ? clean : `/${clean}`}` : `${SITE_URL}/`;
}

/**
 * Canonical for an article page. The stored canonical_url is used only when it
 * is an https URL on the www host whose last path segment is this article's
 * slug; anything else (homepage, other host, another article) falls back to
 * /article/<slug>.
 */
export function articleCanonicalUrl(slug: string, stored?: string | null): string {
  const fallback = `${SITE_URL}/article/${slug}`;
  const value = (stored || "").trim();
  if (!value) return fallback;
  try {
    const parsed = new URL(value);
    const path = parsed.pathname.replace(/\/+$/, "");
    const lastSegment = decodeURIComponent(path.split("/").pop() || "");
    if (parsed.protocol !== "https:" || parsed.host !== "www.thebulletinbriefs.in") return fallback;
    if (lastSegment !== slug) return fallback;
    return `${SITE_URL}${path}`;
  } catch {
    return fallback;
  }
}
