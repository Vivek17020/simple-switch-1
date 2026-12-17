/**
 * Web3 internal-link safety net.
 *
 * Old AI drafts linked to Web3 slugs that never existed (e.g. what-is-ethereum).
 * Rule: a link to a published Web3 article goes to its canonical
 * /web3forindia/<category>/<slug> URL; anything missing falls back to the
 * closest Web3 topic hub. Links are never sent outside the Web3 section.
 *
 * Kept dependency-free: used by the browser, Vercel middleware, and mirrored in
 * supabase/functions/telegram-webhook/web3_links.ts (keep both in sync).
 */

export const WEB3_ROOT = "/web3forindia";

export const WEB3_HUBS = [
  "blockchain-basics",
  "smart-contracts",
  "defi",
  "nfts",
  "crypto-fundamentals",
  "web3-development",
  "blockchain-india",
] as const;

// Order matters: first match wins.
const HUB_RULES: Array<[RegExp, (typeof WEB3_HUBS)[number]]> = [
  [/\bnfts?\b|non-fungible|opensea|nft-/, "nfts"],
  [/smart-contract|solidity|\bvyper\b|\babi\b|hardhat|truffle|foundry|erc-?20|erc-?721|reentrancy/, "smart-contracts"],
  [/\bdefi\b|decentralized-finance|\bdex\b|\bamm\b|uniswap|\baave\b|compound|yield|liquidity|lending|staking|stablecoin|flash-loan/, "defi"],
  [/\bdapps?\b|metamask|ethers|web3-?js|wallet-connect|\bipfs\b|\brpc\b|alchemy|infura|web3-development|frontend|sign-in-with-ethereum/, "web3-development"],
  [/\bindia\b|indian|\brbi\b|\bsebi\b|e-rupee|\bcbdc\b|india-stack/, "blockchain-india"],
  [/bitcoin|\bcrypto|cryptocurrenc|token|\bcoin\b|trading|exchange|market-cap|halving|mining|tax/, "crypto-fundamentals"],
];

const WEB3_SIGNAL =
  /blockchain|bitcoin|ethereum|\bcrypto|cryptocurrenc|solidity|smart-contract|\bnfts?\b|non-fungible|\bdefi\b|\bdapps?\b|web3|metamask|solana|polkadot|cardano|polygon|layer-?2|rollup|\bdao\b|consensus|proof-of-(?:work|stake)|51-percent|\bdex\b|\bamm\b|uniswap|\baave\b|stablecoin|staking|hardhat|truffle|foundry|\bipfs\b|ethers/;

/** True when a slug is clearly about Web3 / blockchain. */
export function isWeb3Slug(slug: string): boolean {
  return WEB3_SIGNAL.test(slug.toLowerCase());
}

/** Closest Web3 topic hub path for a slug. Defaults to blockchain-basics. */
export function web3HubForSlug(slug: string): string {
  const s = slug.toLowerCase();
  for (const [re, hub] of HUB_RULES) if (re.test(s)) return `${WEB3_ROOT}/${hub}`;
  return `${WEB3_ROOT}/blockchain-basics`;
}

/** published slug -> category slug, for Web3 articles only. */
export type Web3Index = Map<string, string>;

const SITE_RE = /^(?:https?:\/\/(?:www\.)?thebulletinbriefs\.in)?/i;

/**
 * Extract the article slug a link points to, when it is an internal article
 * link (/article/x, /web3forindia/article/x, /web3forindia/<hub>/x) or an AI
 * placeholder ([INTERNAL_LINK:x], [INTERNAL:x]). Returns null otherwise.
 */
export function linkedSlug(href: string): string | null {
  const raw = href.trim();
  const ph = raw.match(/^\[(?:INTERNAL_LINK|INTERNAL|LINK)\s*:\s*([^\]]+)\]$/i);
  if (ph) return ph[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || null;
  const path = raw.replace(SITE_RE, "");
  if (!path.startsWith("/")) return null;
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "");
  let m = clean.match(/^\/(?:web3forindia\/)?article\/([^/]+)$/i);
  if (m) return m[1].toLowerCase();
  m = clean.match(/^\/web3forindia\/([^/]+)\/([^/]+)$/i);
  if (m && (WEB3_HUBS as readonly string[]).includes(m[1].toLowerCase())) return m[2].toLowerCase();
  return null;
}

/**
 * Decide where a Web3 article's link should point.
 * - published Web3 article  -> canonical Web3 URL
 * - other published article  -> null (leave the link exactly as it is)
 * - missing article          -> closest Web3 hub
 */
export function resolveWeb3Link(
  href: string,
  index: Web3Index,
  otherPublished?: Set<string>
): string | null {
  const slug = linkedSlug(href);
  if (!slug) return null;
  const cat = index.get(slug);
  if (cat) return `${WEB3_ROOT}/${cat}/${slug}`;
  if (otherPublished?.has(slug)) return null;
  return web3HubForSlug(slug);
}

/** Rewrite every internal link in a Web3 article's HTML. Idempotent. */
export function rewriteWeb3Links(
  html: string,
  index: Web3Index,
  otherPublished?: Set<string>
): { html: string; changed: number } {
  let changed = 0;
  const out = html.replace(/(<a\b[^>]*?\bhref=)(["'])(.*?)\2/gi, (full, pre: string, q: string, href: string) => {
    const target = resolveWeb3Link(href, index, otherPublished);
    if (!target || target === href) return full;
    changed++;
    return `${pre}${q}${target}${q}`;
  });
  return { html: out, changed };
}
