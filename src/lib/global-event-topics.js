/** @typedef {{slug: string, label: string, title: string, description: string, keywords: string[]}} GlobalEventTopic */

/** @type {GlobalEventTopic[]} */
export const GLOBAL_EVENT_TOPICS = [
  {
    slug: "ai-ml",
    label: "AI & Machine Learning",
    title: "AI & Machine Learning Events Worldwide",
    description: "Browse verified upcoming artificial intelligence, machine learning, and generative AI events around the world.",
    keywords: ["AI", "artificial intelligence", "machine learning", "deep learning", "generative AI", "agentic AI", "LLM", "large language model"],
  },
  {
    slug: "cybersecurity",
    label: "Cybersecurity",
    title: "Cybersecurity Events & Conferences Worldwide",
    description: "Find verified upcoming cybersecurity, information security, and ethical hacking events worldwide.",
    keywords: ["cybersecurity", "cyber security", "information security", "infosec", "penetration testing", "ethical hacking", "network security"],
  },
  {
    slug: "web3",
    label: "Web3 & Blockchain",
    title: "Web3 & Blockchain Events Worldwide",
    description: "Discover verified upcoming Web3, blockchain, cryptocurrency, and decentralised technology events around the world.",
    keywords: ["web3", "blockchain", "cryptocurrency", "crypto", "DeFi", "Ethereum", "Bitcoin", "smart contract"],
  },
  {
    slug: "cloud-devops",
    label: "Cloud & DevOps",
    title: "Cloud & DevOps Events Worldwide",
    description: "Explore verified upcoming cloud computing, DevOps, infrastructure, and site reliability events worldwide.",
    keywords: ["cloud computing", "cloud native", "DevOps", "Kubernetes", "Docker", "AWS", "Azure", "Google Cloud", "site reliability", "SRE", "infrastructure"],
  },
  {
    slug: "data-science",
    label: "Data Science & Analytics",
    title: "Data Science & Analytics Events Worldwide",
    description: "Browse verified upcoming data science, data engineering, analytics, and big data events worldwide.",
    keywords: ["data science", "data analytics", "data engineering", "big data", "business intelligence", "analytics"],
  },
  {
    slug: "developer-tools",
    label: "Software & Developer Tools",
    title: "Software & Developer Events Worldwide",
    description: "Find verified upcoming software engineering, developer tools, programming, and open-source events worldwide.",
    keywords: ["software engineering", "developer tools", "software development", "programming", "open source", "API", "coding"],
  },
  {
    slug: "fintech",
    label: "FinTech",
    title: "FinTech Events & Conferences Worldwide",
    description: "Discover verified upcoming financial technology, digital banking, payments, and insurtech events worldwide.",
    keywords: ["fintech", "financial technology", "digital banking", "payments technology", "banking technology", "insurtech", "wealthtech"],
  },
];

export const MIN_INDEXABLE_EVENT_TOPIC_COUNT = 2;

function normalizedText(value) {
  return String(value ?? "")
    .toLocaleLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** @param {unknown} slug */
export function getGlobalEventTopic(slug) {
  return GLOBAL_EVENT_TOPICS.find((topic) => topic.slug === slug);
}

/** @param {any} event @param {GlobalEventTopic|string} topicOrSlug */
export function matchesGlobalEventTopic(event, topicOrSlug) {
  const topic = typeof topicOrSlug === "string" ? getGlobalEventTopic(topicOrSlug) : topicOrSlug;
  if (!topic) return false;
  const searchableText = normalizedText([
    event?.title,
    event?.summary,
    event?.full_description,
  ].filter(Boolean).join(" "));
  if (!searchableText) return false;
  const paddedText = ` ${searchableText} `;
  return topic.keywords.some((keyword) => paddedText.includes(` ${normalizedText(keyword)} `));
}

/** @param {any} event @param {number} now */
export function isActiveGlobalEvent(event, now = Date.now()) {
  if (event?.status !== "published" || event?.is_verified !== true || event?.lifecycle_status === "cancelled") return false;
  const end = Date.parse(event.ends_at || event.starts_at || "");
  return Number.isNaN(end) || end >= now;
}

/** @param {any[]} events @param {number} now */
export function getGlobalEventTopicCounts(events, now = Date.now()) {
  return GLOBAL_EVENT_TOPICS.reduce((counts, topic) => {
    counts[topic.slug] = (events ?? []).filter((event) =>
      isActiveGlobalEvent(event, now) && matchesGlobalEventTopic(event, topic)
    ).length;
    return counts;
  }, /** @type {Record<string, number>} */ ({}));
}

/** @param {any[]} events @param {string} topicSlug @param {number} now */
export function filterGlobalEventsByTopic(events, topicSlug, now = Date.now()) {
  const topic = getGlobalEventTopic(topicSlug);
  if (!topic) return [];
  return (events ?? []).filter((event) =>
    isActiveGlobalEvent(event, now) && matchesGlobalEventTopic(event, topic)
  );
}

/** @param {any[]} events @param {number} now */
export function getIndexableGlobalEventTopics(events, now = Date.now()) {
  const counts = getGlobalEventTopicCounts(events, now);
  return GLOBAL_EVENT_TOPICS.filter((topic) => counts[topic.slug] >= MIN_INDEXABLE_EVENT_TOPIC_COUNT);
}