import type { ResumeParseResult } from "./parse-resume";
import type { Extraction } from "./keyword-extractor";

export interface FormatIssue {
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
}

export interface AtsReport {
  overallScore: number; // 0-100
  keywordScore: number;
  skillsScore: number;
  formatScore: number;
  contactScore: number;
  extraction: Extraction;
  formatIssues: FormatIssue[];
  contactFound: { email: boolean; phone: boolean; linkedin: boolean };
  overStuffed: string[];
  fixList: string[];
}

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(\+?\d[\d\s\-().]{7,}\d)/;
const LINKEDIN_RE = /linkedin\.com\/(in|pub)\//i;

const SECTION_HEADS = ["experience", "work experience", "education", "skills", "projects", "summary", "objective"];

export function scoreResume(resume: ResumeParseResult, extraction: Extraction): AtsReport {
  const text = resume.text;
  const lower = text.toLowerCase();

  // 1. Skills score — weighted by JD frequency
  let jdWeightTotal = 0;
  let matchedWeight = 0;
  for (const s of extraction.skills) {
    jdWeightTotal += s.jdCount;
    if (s.status === "matched") matchedWeight += s.jdCount;
  }
  const skillsScore = jdWeightTotal === 0 ? 100 : Math.round((matchedWeight / jdWeightTotal) * 100);

  // 2. Free keyword score
  const kwTotal = extraction.freeKeywords.length;
  const kwMatched = extraction.freeKeywords.filter((k) => k.status === "matched").length;
  const keywordScore = kwTotal === 0 ? 100 : Math.round((kwMatched / kwTotal) * 100);

  // 3. Formatting checks
  const formatIssues: FormatIssue[] = [];
  const meta = resume.meta;
  if (meta.hasTables) formatIssues.push({ severity: "high", title: "Tables detected", detail: "ATS parsers frequently mis-order or drop text inside tables. Convert tables to plain text or bullet points." });
  if (meta.hasMultipleColumns) formatIssues.push({ severity: "high", title: "Multi-column layout", detail: "Two-column resumes are parsed column-by-column, jumbling your content. Use a single-column layout." });
  if (meta.hasImages) formatIssues.push({ severity: "medium", title: `${meta.imageCount} image(s) detected`, detail: "Logos, photos, and icons are invisible to ATS. Move any critical info out of images into text." });
  if (meta.hasHeadersFooters) formatIssues.push({ severity: "medium", title: "Headers/footers detected", detail: "Many ATS ignore headers and footers. Move contact info into the main body." });

  const foundSections = SECTION_HEADS.filter((h) => new RegExp(`\\b${h}\\b`, "i").test(text));
  if (!foundSections.includes("experience") && !foundSections.includes("work experience")) {
    formatIssues.push({ severity: "high", title: "Missing 'Experience' heading", detail: "ATS look for a clearly labeled Experience section." });
  }
  if (!foundSections.includes("education")) {
    formatIssues.push({ severity: "medium", title: "Missing 'Education' heading", detail: "Add a labeled Education section." });
  }
  if (!foundSections.includes("skills")) {
    formatIssues.push({ severity: "medium", title: "Missing 'Skills' heading", detail: "A dedicated Skills section helps keyword extraction." });
  }

  if (meta.wordCount < 250) {
    formatIssues.push({ severity: "medium", title: "Resume seems very short", detail: `Only ${meta.wordCount} words. Most successful resumes have 400–800 words.` });
  } else if (meta.wordCount > 1200) {
    formatIssues.push({ severity: "low", title: "Resume is long", detail: `${meta.wordCount} words. Consider trimming to under 1000 for entry/mid-level roles.` });
  }

  if (resume.fileType === "pdf" && meta.wordCount < 50) {
    formatIssues.push({ severity: "high", title: "Very little text extracted", detail: "Your PDF may be a scanned image. Export a text-based PDF from Word/Google Docs — ATS cannot read scans without OCR." });
  }

  const formatScore = Math.max(0, 100 - formatIssues.reduce((acc, i) => acc + (i.severity === "high" ? 20 : i.severity === "medium" ? 10 : 5), 0));

  // 4. Contact info
  const contactFound = {
    email: EMAIL_RE.test(text),
    phone: PHONE_RE.test(text),
    linkedin: LINKEDIN_RE.test(text),
  };
  const contactScore = Math.round(((contactFound.email ? 40 : 0) + (contactFound.phone ? 40 : 0) + (contactFound.linkedin ? 20 : 0)));

  // 5. Keyword stuffing check (>3% density for any single skill)
  const overStuffed: string[] = [];
  for (const s of extraction.skills) {
    if (s.resumeCount === 0) continue;
    const density = s.resumeCount / Math.max(1, extraction.resumeWordCount);
    if (density > 0.03 && s.resumeCount >= 5) overStuffed.push(s.canonical);
  }

  // Overall = weighted
  const overallScore = Math.round(skillsScore * 0.4 + keywordScore * 0.2 + formatScore * 0.3 + contactScore * 0.1);

  // Actionable fix list
  const fixList: string[] = [];
  const missingSkills = extraction.skills.filter((s) => s.status === "missing").slice(0, 8);
  if (missingSkills.length) {
    fixList.push(`Add these ${missingSkills.length} missing skills if you have them: ${missingSkills.map((s) => s.canonical).join(", ")}.`);
  }
  const missingKw = extraction.freeKeywords.filter((k) => k.status === "missing").slice(0, 6);
  if (missingKw.length) {
    fixList.push(`Weave in these JD terms naturally: ${missingKw.map((k) => k.word).join(", ")}.`);
  }
  for (const issue of formatIssues.filter((i) => i.severity === "high")) fixList.push(`Fix formatting: ${issue.title.toLowerCase()} — ${issue.detail}`);
  if (!contactFound.email) fixList.push("Add a professional email address at the top of the resume.");
  if (!contactFound.phone) fixList.push("Add a phone number in the header.");
  if (!contactFound.linkedin) fixList.push("Add your LinkedIn profile URL.");
  if (overStuffed.length) fixList.push(`Reduce repetition of: ${overStuffed.join(", ")} — ATS may flag as keyword stuffing.`);

  return {
    overallScore,
    keywordScore,
    skillsScore,
    formatScore,
    contactScore,
    extraction,
    formatIssues,
    contactFound,
    overStuffed,
    fixList,
  };
}
