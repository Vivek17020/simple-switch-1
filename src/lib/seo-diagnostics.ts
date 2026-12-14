/**
 * Pure, unit-testable SEO diagnostic engine.
 * Every verdict is derived from facts passed in — nothing here fetches or invents data.
 */

export type SiteMode =
  | 'INDEXING'
  | 'DISCOVERY'
  | 'RANKING'
  | 'CTR'
  | 'DECAY'
  | 'GROWTH'
  | 'INSUFFICIENT_DATA';

export interface WindowMetrics {
  clicks: number;
  impressions: number;
  avgCtr: number;
  avgPosition: number;
}

export interface IndexingCounts {
  INDEXED?: number;
  CRAWLED_NOT_INDEXED?: number;
  DISCOVERED_NOT_INDEXED?: number;
  EXCLUDED?: number;
  CANONICAL_PROBLEM?: number;
  UNKNOWN?: number;
}

export interface LinkGraphSummary {
  totalNodes: number;
  orphanCount: number;
  weakCount: number;
  deadEndCount: number;
}

export interface PageSignal {
  url: string;
  slug?: string;
  title?: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  clicksDelta?: number;
  ageDays?: number;
  indexState?: string;
  inboundLinks?: number;
  demandVolume?: number | null;
  difficulty?: number | null;
  topicCluster?: string | null;
}

export interface SignalBundle {
  windowDays: number;
  current: WindowMetrics;
  previous: WindowMetrics;
  totalPublished: number;
  indexing?: { counts: IndexingCounts; totalChecked: number };
  links?: LinkGraphSummary;
  pages: PageSignal[];
  semrushAvailable?: boolean;
}

export interface Evidence {
  label: string;
  value: string;
}

export interface ModeVerdict {
  mode: SiteMode;
  headline: string;
  blocker: string;
  doThisFirst: string;
  evidence: Evidence[];
  insufficientReason?: string;
}

/** Minimum data thresholds — below these we refuse to give a verdict. */
export const THRESHOLDS = {
  ctrImpressions: 100,
  pageCtrImpressions: 100,
  decayImpressions: 50,
  modeImpressions: 50,
};

/** Rough organic CTR-by-position curve, used only to detect *gaps*, never to promise traffic. */
export function expectedCtr(position: number): number {
  if (!position || position <= 0) return 0;
  const curve: [number, number][] = [
    [1, 0.27], [2, 0.15], [3, 0.11], [4, 0.08], [5, 0.06],
    [6, 0.05], [7, 0.04], [8, 0.033], [9, 0.028], [10, 0.025],
    [15, 0.015], [20, 0.009], [30, 0.005], [50, 0.002],
  ];
  if (position <= 1) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [p1, c1] = curve[i - 1];
    const [p2, c2] = curve[i];
    if (position <= p2) {
      const t = (position - p1) / (p2 - p1);
      return c1 + t * (c2 - c1);
    }
  }
  return 0.001;
}

export function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

function safeRatio(a: number, b: number): number {
  return b > 0 ? a / b : 0;
}

export interface Ratios {
  indexedRatio: number | null;
  crawledNotIndexedRatio: number | null;
  discoveredNotIndexedRatio: number | null;
  canonicalProblemRatio: number | null;
  coverageChecked: number;
  impressionCoverage: number;
  pagesWithImpressions: number;
  ctrGapPages: number;
  nearTopPages: number;
  decliningPages: number;
  clicksDelta: number;
  clicksDeltaPct: number | null;
  impressionsDelta: number;
  impressionsDeltaPct: number | null;
  ctrVsExpected: number | null;
}

export function computeRatios(b: SignalBundle): Ratios {
  const counts = b.indexing?.counts || {};
  const checked = b.indexing?.totalChecked || 0;
  const pages = b.pages || [];
  const withImpr = pages.filter((p) => p.impressions > 0).length;

  const ctrGapPages = pages.filter(
    (p) => p.impressions >= THRESHOLDS.pageCtrImpressions && p.ctr < expectedCtr(p.position) * 0.5,
  ).length;
  const nearTopPages = pages.filter((p) => p.position >= 8 && p.position <= 20 && p.impressions > 0).length;
  const decliningPages = pages.filter((p) => (p.clicksDelta ?? 0) < 0).length;

  const clicksDelta = b.current.clicks - b.previous.clicks;
  const impressionsDelta = b.current.impressions - b.previous.impressions;

  const weightedExpected = pages.reduce((s, p) => s + expectedCtr(p.position) * p.impressions, 0);
  const totalImpr = pages.reduce((s, p) => s + p.impressions, 0);

  return {
    indexedRatio: checked ? safeRatio(counts.INDEXED || 0, checked) : null,
    crawledNotIndexedRatio: checked ? safeRatio(counts.CRAWLED_NOT_INDEXED || 0, checked) : null,
    discoveredNotIndexedRatio: checked ? safeRatio(counts.DISCOVERED_NOT_INDEXED || 0, checked) : null,
    canonicalProblemRatio: checked ? safeRatio(counts.CANONICAL_PROBLEM || 0, checked) : null,
    coverageChecked: checked,
    impressionCoverage: safeRatio(withImpr, b.totalPublished || pages.length || 1),
    pagesWithImpressions: withImpr,
    ctrGapPages,
    nearTopPages,
    decliningPages,
    clicksDelta,
    clicksDeltaPct: b.previous.clicks > 0 ? clicksDelta / b.previous.clicks : null,
    impressionsDelta,
    impressionsDeltaPct: b.previous.impressions > 0 ? impressionsDelta / b.previous.impressions : null,
    ctrVsExpected: totalImpr >= THRESHOLDS.ctrImpressions && weightedExpected > 0
      ? (b.current.avgCtr * totalImpr) / weightedExpected
      : null,
  };
}

/**
 * Decide the site mode from a rule chain over several signals.
 * Never decided by a single metric; each mode carries the evidence that triggered it.
 */
export function detectSiteMode(b: SignalBundle): ModeVerdict {
  const r = computeRatios(b);
  const ev: Evidence[] = [];

  if (b.current.impressions < THRESHOLDS.modeImpressions) {
    return {
      mode: 'INSUFFICIENT_DATA',
      headline: 'Not enough search data in this window',
      blocker: `Only ${b.current.impressions} impressions in the last ${b.windowDays} day(s).`,
      doThisFirst: 'Widen the window to 28 or 90 days, or wait for more Search Console data.',
      evidence: [
        { label: 'Impressions', value: String(b.current.impressions) },
        { label: 'Threshold', value: String(THRESHOLDS.modeImpressions) },
      ],
      insufficientReason: 'Below the minimum impression threshold for any reliable verdict.',
    };
  }

  // 1. Indexing — pages Google has crawled but refuses to index.
  if (r.coverageChecked >= 20 && (r.indexedRatio ?? 1) < 0.7 && ((r.crawledNotIndexedRatio ?? 0) + (r.canonicalProblemRatio ?? 0)) > 0.2) {
    ev.push({ label: 'Indexed', value: `${pct(r.indexedRatio ?? 0)} of ${r.coverageChecked} inspected URLs` });
    ev.push({ label: 'Crawled, not indexed', value: pct(r.crawledNotIndexedRatio ?? 0) });
    ev.push({ label: 'Canonical conflicts', value: pct(r.canonicalProblemRatio ?? 0) });
    return {
      mode: 'INDEXING',
      headline: 'Google is crawling but not indexing enough of your pages',
      blocker: `${pct(1 - (r.indexedRatio ?? 0))} of inspected URLs are not indexed.`,
      doThisFirst: 'Fix canonical conflicts and strengthen thin pages that were crawled but not indexed.',
      evidence: ev,
    };
  }

  // 2. Discovery — indexed, but a large share of the catalogue never gets shown.
  if (r.impressionCoverage < 0.4 && b.totalPublished >= 50) {
    ev.push({ label: 'Pages with impressions', value: `${r.pagesWithImpressions} of ${b.totalPublished}` });
    ev.push({ label: 'Coverage', value: pct(r.impressionCoverage) });
    if (b.links) ev.push({ label: 'Orphan pages', value: String(b.links.orphanCount) });
    return {
      mode: 'DISCOVERY',
      headline: 'Most of your catalogue never gets shown in search',
      blocker: `Only ${pct(r.impressionCoverage)} of published articles received any impressions.`,
      doThisFirst: 'Add internal links from your strongest pages to orphaned articles in the same cluster.',
      evidence: ev,
    };
  }

  // 3. Decay — a real prior baseline exists and clicks fell materially.
  if (b.previous.impressions >= THRESHOLDS.decayImpressions && (r.clicksDeltaPct ?? 0) < -0.2) {
    ev.push({ label: 'Clicks', value: `${b.current.clicks} vs ${b.previous.clicks} previous` });
    ev.push({ label: 'Change', value: pct(r.clicksDeltaPct ?? 0) });
    ev.push({ label: 'Declining pages', value: String(r.decliningPages) });
    return {
      mode: 'DECAY',
      headline: 'Traffic is falling against the previous period',
      blocker: `Clicks are down ${pct(Math.abs(r.clicksDeltaPct ?? 0))} versus the previous ${b.windowDays} day(s).`,
      doThisFirst: 'Refresh the declining pages that still hold impressions before publishing anything new.',
      evidence: ev,
    };
  }

  // 4. CTR — ranking well but under-clicked (needs enough impressions to judge).
  if (r.ctrVsExpected !== null && r.ctrVsExpected < 0.6 && r.ctrGapPages >= 3) {
    ev.push({ label: 'CTR vs expected', value: `${(r.ctrVsExpected * 100).toFixed(0)}% of curve` });
    ev.push({ label: 'Pages below curve', value: String(r.ctrGapPages) });
    ev.push({ label: 'Average position', value: b.current.avgPosition.toFixed(1) });
    return {
      mode: 'CTR',
      headline: 'You rank, but titles and descriptions are under-earning clicks',
      blocker: `Site CTR is ${(r.ctrVsExpected * 100).toFixed(0)}% of what your positions should earn.`,
      doThisFirst: 'Rewrite titles and meta descriptions on the highest-impression pages below the curve.',
      evidence: ev,
    };
  }

  // 5. Ranking — visible, but stuck outside the top 10.
  if (r.nearTopPages >= 3 && b.current.avgPosition > 10) {
    ev.push({ label: 'Pages in positions 8-20', value: String(r.nearTopPages) });
    ev.push({ label: 'Average position', value: b.current.avgPosition.toFixed(1) });
    return {
      mode: 'RANKING',
      headline: 'You are close to page one on several queries',
      blocker: `${r.nearTopPages} pages sit in positions 8-20 with real impressions.`,
      doThisFirst: 'Expand and internally link the near-top pages with the highest impressions.',
      evidence: ev,
    };
  }

  ev.push({ label: 'Clicks', value: `${b.current.clicks} (${r.clicksDeltaPct !== null ? pct(r.clicksDeltaPct) : 'no baseline'})` });
  ev.push({ label: 'Impressions', value: String(b.current.impressions) });
  ev.push({ label: 'Coverage', value: pct(r.impressionCoverage) });
  return {
    mode: 'GROWTH',
    headline: 'Fundamentals are healthy — push into new demand',
    blocker: 'No single blocking problem detected in this window.',
    doThisFirst: 'Build depth in your strongest topic cluster rather than spreading across new topics.',
    evidence: ev,
  };
}

export type ProblemType =
  | 'NOT_INDEXED'
  | 'NO_IMPRESSIONS'
  | 'CTR_GAP'
  | 'NEAR_TOP'
  | 'DECLINING'
  | 'UNDER_LINKED'
  | 'HEALTHY';

export interface ScoredPage extends PageSignal {
  opportunityScore: number;
  problemType: ProblemType;
  reasons: string[];
}

export interface ScoreWeights {
  clusterBoost?: Record<string, number>;
}

/**
 * Weighted opportunity score. Age alone never scores; every point carries a reason.
 */
export function scorePage(p: PageSignal, weights: ScoreWeights = {}): ScoredPage {
  const reasons: string[] = [];
  let score = 0;
  let problemType: ProblemType = 'HEALTHY';

  // Indexing status
  if (p.indexState === 'CRAWLED_NOT_INDEXED' || p.indexState === 'CANONICAL_PROBLEM') {
    score += 40;
    problemType = 'NOT_INDEXED';
    reasons.push(`Google inspected this URL and reported ${p.indexState.replace(/_/g, ' ').toLowerCase()}`);
  } else if (p.indexState === 'DISCOVERED_NOT_INDEXED') {
    score += 25;
    problemType = 'NOT_INDEXED';
    reasons.push('Discovered but not yet crawled by Google');
  }

  // GSC visibility
  if (p.impressions > 0) {
    const visib = Math.min(30, Math.log10(p.impressions + 1) * 12);
    score += visib;
    reasons.push(`${p.impressions} impressions in the window`);
  } else if (problemType === 'HEALTHY') {
    problemType = 'NO_IMPRESSIONS';
    score += 12;
    reasons.push('No impressions recorded — not competing for any query yet');
  }

  // CTR gap (only above threshold)
  if (p.impressions >= THRESHOLDS.pageCtrImpressions) {
    const exp = expectedCtr(p.position);
    if (exp > 0 && p.ctr < exp * 0.6) {
      score += Math.min(30, (exp - p.ctr) * p.impressions * 0.5);
      if (problemType === 'HEALTHY') problemType = 'CTR_GAP';
      reasons.push(`CTR ${pct(p.ctr)} vs ~${pct(exp)} expected at position ${p.position.toFixed(1)}`);
    }
  }

  // Ranking opportunity
  if (p.position >= 8 && p.position <= 20 && p.impressions > 0) {
    score += 20;
    if (problemType === 'HEALTHY') problemType = 'NEAR_TOP';
    reasons.push(`Position ${p.position.toFixed(1)} — one step from page one`);
  }

  // Decay
  if ((p.clicksDelta ?? 0) < 0 && p.impressions >= THRESHOLDS.decayImpressions) {
    score += Math.min(20, Math.abs(p.clicksDelta as number) * 2);
    if (problemType === 'HEALTHY') problemType = 'DECLINING';
    reasons.push(`Clicks down ${Math.abs(p.clicksDelta as number)} versus the previous period`);
  }

  // Internal link support
  if ((p.inboundLinks ?? null) !== null && (p.inboundLinks as number) < 2) {
    score += 10;
    if (problemType === 'HEALTHY') problemType = 'UNDER_LINKED';
    reasons.push(`Only ${p.inboundLinks} internal link(s) point here`);
  }

  // Semrush demand (absent until the connection exists)
  if (p.demandVolume != null && p.demandVolume > 0) {
    score += Math.min(20, Math.log10(p.demandVolume + 1) * 8);
    reasons.push(`Semrush demand ~${p.demandVolume}/mo`);
    if (p.difficulty != null) {
      score -= Math.min(15, p.difficulty * 0.15);
      reasons.push(`Keyword difficulty ${p.difficulty}`);
    }
  }

  // Cluster performance feedback (from the measurement loop)
  if (p.topicCluster && weights.clusterBoost?.[p.topicCluster]) {
    const boost = weights.clusterBoost[p.topicCluster];
    score += boost;
    reasons.push(boost > 0
      ? `Past fixes in "${p.topicCluster}" measured as working`
      : `Past fixes in "${p.topicCluster}" did not move the needle`);
  }

  return { ...p, opportunityScore: Math.max(0, Math.round(score)), problemType, reasons };
}

export type GapAction = 'OPTIMIZE' | 'EXPAND' | 'CONSOLIDATE' | 'NEW_ARTICLE' | 'LOW_PRIORITY' | 'NOT_RELEVANT';

export interface QueryCandidate {
  query: string;
  impressions: number;
  clicks: number;
  position: number;
  volume?: number | null;
  difficulty?: number | null;
}

export interface GapResult {
  query: string;
  action: GapAction;
  matchedUrls: string[];
  reason: string;
}

function tokens(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2);
}

function overlap(a: string, b: string): number {
  const ta = tokens(a);
  const tb = new Set(tokens(b));
  if (!ta.length) return 0;
  return ta.filter((t) => tb.has(t)).length / ta.length;
}

/**
 * Classify each candidate query against existing pages.
 * Improving an existing page is always preferred over creating a new one.
 */
export function classifyGap(
  candidate: QueryCandidate,
  pages: { url: string; title: string }[],
): GapResult {
  const matches = pages
    .map((p) => ({ ...p, score: overlap(candidate.query, p.title) }))
    .filter((p) => p.score >= 0.5)
    .sort((a, b) => b.score - a.score);

  const matchedUrls = matches.slice(0, 3).map((m) => m.url);

  if (matches.length >= 3) {
    return {
      query: candidate.query,
      action: 'CONSOLIDATE',
      matchedUrls,
      reason: `${matches.length} existing pages target this query — they compete with each other.`,
    };
  }
  if (matches.length >= 1) {
    if (candidate.position > 0 && candidate.position <= 20) {
      return {
        query: candidate.query,
        action: 'OPTIMIZE',
        matchedUrls,
        reason: `Already ranking at position ${candidate.position.toFixed(1)} — improve the existing page.`,
      };
    }
    return {
      query: candidate.query,
      action: 'EXPAND',
      matchedUrls,
      reason: 'A related page exists but does not cover this query in depth.',
    };
  }
  if ((candidate.impressions || 0) >= 10 || (candidate.volume || 0) >= 100) {
    if ((candidate.difficulty ?? 0) > 70) {
      return {
        query: candidate.query,
        action: 'LOW_PRIORITY',
        matchedUrls: [],
        reason: `No page covers it and keyword difficulty is ${candidate.difficulty}.`,
      };
    }
    return {
      query: candidate.query,
      action: 'NEW_ARTICLE',
      matchedUrls: [],
      reason: `Real demand with no matching page (${candidate.impressions} impressions in window).`,
    };
  }
  return {
    query: candidate.query,
    action: 'NOT_RELEVANT',
    matchedUrls: [],
    reason: 'Too little measured demand to justify work.',
  };
}