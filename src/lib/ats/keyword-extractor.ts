import { SKILLS, STOPWORDS, type SkillEntry, type SkillCategory } from "./skills-dictionary";

export interface MatchedSkill {
  canonical: string;
  category: SkillCategory;
  jdCount: number;
  resumeCount: number;
  status: "matched" | "missing" | "partial";
}

export interface FreeKeyword {
  word: string;
  jdCount: number;
  resumeCount: number;
  status: "matched" | "missing";
}

export interface Extraction {
  skills: MatchedSkill[];
  freeKeywords: FreeKeyword[];
  jdWordCount: number;
  resumeWordCount: number;
}

const norm = (s: string) => s.toLowerCase();

function countOccurrences(text: string, phrase: string): number {
  // Word boundary match, phrase-safe. Escape regex chars.
  const esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Allow surrounding non-word for phrases with symbols like "c++", "c#", "ci/cd".
  const re = new RegExp(`(?:^|[^a-z0-9+#/.])${esc}(?=$|[^a-z0-9+#/.])`, "gi");
  const m = text.match(re);
  return m ? m.length : 0;
}

function findSkill(text: string, entry: SkillEntry): number {
  let count = 0;
  const t = norm(text);
  for (const syn of entry.synonyms) count += countOccurrences(t, syn);
  return count;
}

export function extract(jdText: string, resumeText: string): Extraction {
  const skills: MatchedSkill[] = [];
  for (const entry of SKILLS) {
    const jdCount = findSkill(jdText, entry);
    if (jdCount === 0) continue;
    const resumeCount = findSkill(resumeText, entry);
    skills.push({
      canonical: entry.canonical,
      category: entry.category,
      jdCount,
      resumeCount,
      status: resumeCount > 0 ? "matched" : "missing",
    });
  }

  // Free keyword extraction: top JD terms (frequency-weighted, filtered)
  const jdWords = tokenize(jdText);
  const freq: Record<string, number> = {};
  for (const w of jdWords) {
    if (w.length < 3 || STOPWORDS.has(w)) continue;
    if (/^\d+$/.test(w)) continue;
    freq[w] = (freq[w] || 0) + 1;
  }
  // Remove words already covered by matched skills
  const skillTokens = new Set<string>();
  for (const entry of SKILLS) {
    for (const syn of entry.synonyms) {
      for (const tok of tokenize(syn)) skillTokens.add(tok);
    }
  }
  const resumeLower = norm(resumeText);
  const freeKeywords: FreeKeyword[] = Object.entries(freq)
    .filter(([w, c]) => c >= 2 && !skillTokens.has(w))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([w, c]) => {
      const resumeCount = countOccurrences(resumeLower, w);
      return { word: w, jdCount: c, resumeCount, status: resumeCount > 0 ? "matched" : "missing" };
    });

  return {
    skills: skills.sort((a, b) => b.jdCount - a.jdCount),
    freeKeywords,
    jdWordCount: jdWords.length,
    resumeWordCount: tokenize(resumeText).length,
  };
}

function tokenize(s: string): string[] {
  return (norm(s).match(/\b[a-z][a-z0-9+#.-]{1,}\b/g) || []);
}
