import { cleanInternalLinks } from "./clean-internal-links.js";
import { DEFAULT_SHARE_IMAGE, SITE_URL } from "./site-url.js";

/** First-response HTML for search and social crawlers. */

const CRAWLER_RE =
  /googlebot|google-inspectiontool|googleother|storebot-google|adsbot-google|mediapartners-google|bingbot|bingpreview|msnbot|duckduckbot|yandex|baiduspider|slurp|applebot|petalbot|facebookexternalhit|facebot|twitterbot|linkedinbot|whatsapp|telegrambot|slackbot|discordbot|pinterest|redditbot|gptbot|oai-searchbot|chatgpt-user|claudebot|perplexitybot|amazonbot|semrushbot|ahrefsbot/i;

export function isCrawler(userAgent: string | null | undefined): boolean {
  return !!userAgent && CRAWLER_RE.test(userAgent);
}

export type CrawlerArticle = {
  slug: string;
  title: string;
  content?: string | null;
  excerpt?: string | null;
  author?: string | null;
  image_url?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  tags?: string[] | null;
};

/** Public author details for the byline; every field is optional and never invented. */
export type CrawlerAuthor = {
  username?: string | null;
  full_name?: string | null;
  job_title?: string | null;
  author_bio?: string | null;
  linkedin_url?: string | null;
};

const SITE_TITLE = "TheBulletinBriefs";

/** schema.org author for an article: a Person with only the details the profile really has. */
export function authorSchema(name: string | null | undefined, profile?: CrawlerAuthor | null) {
  const displayName = (profile?.full_name || name || "").trim();
  if (!displayName) return { "@type": "Organization", name: SITE_TITLE };
  const person: Record<string, unknown> = { "@type": "Person", name: displayName };
  const username = (profile?.username || "").trim();
  if (username) {
    const url = `${SITE_URL}/author/${encodeURIComponent(username)}`;
    person["@id"] = `${url}#person`;
    person.url = url;
  }
  if (profile?.job_title?.trim()) person.jobTitle = profile.job_title.trim();
  if (profile?.author_bio?.trim()) person.description = profile.author_bio.trim();
  if (/^https:\/\//.test(profile?.linkedin_url || "")) person.sameAs = [profile!.linkedin_url];
  if (profile) person.worksFor = { "@type": "Organization", name: SITE_TITLE, url: SITE_URL };
  return person;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Article body as stored, minus anything executable or inline-binary. */
export function safeArticleBody(content: string | null | undefined): string {
  const raw = cleanInternalLinks(content || "");
  return raw
    .replace(/<(script|style|iframe|object|embed|form)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|style|iframe|object|embed|form|link|meta|base)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(/<img\b[^>]*src\s*=\s*(["'])data:[^"']*\1[^>]*>/gi, "");
}

function plainText(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

export function articleHeadValues(article: CrawlerArticle, canonicalUrl: string) {
  const baseTitle = (article.meta_title || article.title || "").trim();
  const title = baseTitle.includes(SITE_TITLE) ? baseTitle : `${baseTitle} | ${SITE_TITLE}`;
  const description = (
    article.meta_description ||
    article.excerpt ||
    plainText(article.content || "").slice(0, 155)
  ).trim();
  const image = /^https:\/\//.test(article.image_url || "") ? (article.image_url as string) : DEFAULT_SHARE_IMAGE;
  return { title, description, image, canonicalUrl };
}

/** Builds a standalone article document without fetching the SPA shell. */
export function renderArticleHtml(
  article: CrawlerArticle,
  canonicalUrl: string,
  author?: CrawlerAuthor | null,
): string | null {
  const head = articleHeadValues(article, canonicalUrl);
  if (!head.title || !article.slug) return null;

  const keywords = (article.tags || []).join(", ");
  const headTags = [
    `<meta name="description" content="${escapeHtml(head.description)}" />`,
    ...(keywords ? [`<meta name="keywords" content="${escapeHtml(keywords)}" />`] : []),
    `<link rel="canonical" href="${escapeHtml(head.canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtml(head.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(head.description)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:url" content="${escapeHtml(head.canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(head.image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(head.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(head.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(head.image)}" />`,
  ];

  const published = article.published_at || article.created_at || null;
  const modified = article.updated_at || published;
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: (article.title || "").slice(0, 110),
    description: head.description,
    image: [head.image],
    mainEntityOfPage: head.canonicalUrl,
    url: head.canonicalUrl,
    author: authorSchema(article.author, author),
    publisher: { "@type": "Organization", name: SITE_TITLE },
  };
  if (published) jsonLd.datePublished = published;
  if (modified) jsonLd.dateModified = modified;
  headTags.push(
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`,
  );

  const bylineName = (author?.full_name || article.author || "").trim();
  const byline = [
    bylineName
      ? author?.username
        ? `By <a rel="author" href="${SITE_URL}/author/${encodeURIComponent(author.username)}">${escapeHtml(bylineName)}</a>` +
          (author.job_title ? `, ${escapeHtml(author.job_title)}` : "")
        : `By ${escapeHtml(bylineName)}`
      : "",
    published ? `<time datetime="${escapeHtml(published)}">${escapeHtml(published.slice(0, 10))}</time>` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const body =
    `<main><article>` +
    `<h1>${escapeHtml(article.title || "")}</h1>` +
    (byline ? `<p>${byline}</p>` : "") +
    (article.image_url && /^https:\/\//.test(article.image_url)
      ? `<img src="${escapeHtml(article.image_url)}" alt="${escapeHtml(article.title || "")}" />`
      : "") +
    (article.excerpt ? `<p>${escapeHtml(article.excerpt)}</p>` : "") +
    `<div>${safeArticleBody(article.content)}</div>` +
    `</article></main>`;

  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8" />` +
    `<meta name="viewport" content="width=device-width, initial-scale=1" />` +
    `<title>${escapeHtml(head.title)}</title>${headTags.join("")}` +
    `</head><body><div id="root">${body}</div></body></html>`
  );
}
