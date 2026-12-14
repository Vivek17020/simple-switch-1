export interface ExamCategoryDef {
  slug: string;
  name: string;
  tagline: string;
  /** Values that may appear in exam_master.category for this group */
  match: string[];
}

export const EXAM_CATEGORIES: ExamCategoryDef[] = [
  {
    slug: "ssc",
    name: "SSC",
    tagline: "CGL, CHSL, MTS, GD Constable and more",
    match: ["ssc", "staff selection commission"],
  },
  {
    slug: "banking",
    name: "Banking",
    tagline: "IBPS, SBI PO & Clerk, RBI, NABARD",
    match: ["banking", "bank", "ibps", "sbi", "rbi"],
  },
  {
    slug: "railway",
    name: "Railway",
    tagline: "RRB NTPC, Group D, ALP, JE",
    match: ["railway", "rrb", "railways"],
  },
  {
    slug: "teaching",
    name: "Teaching",
    tagline: "CTET, State TET, KVS, NVS, UGC NET",
    match: ["teaching", "teacher", "ctet", "tet"],
  },
  {
    slug: "defence",
    name: "Defence",
    tagline: "NDA, CDS, AFCAT, Agniveer, Coast Guard",
    match: ["defence", "defense", "military", "nda", "cds"],
  },
  {
    slug: "state-psc",
    name: "State PSC",
    tagline: "BPSC, MPPSC, UPPSC, RPSC and other state exams",
    match: ["state psc", "psc", "state", "state pcs"],
  },
  {
    slug: "police",
    name: "Police",
    tagline: "State police, SI, constable recruitment",
    match: ["police", "constable", "si"],
  },
];

export function categoryBySlug(slug?: string) {
  return EXAM_CATEGORIES.find((c) => c.slug === slug);
}

export function matchesCategory(examCategory: string | null | undefined, def: ExamCategoryDef) {
  if (!examCategory) return false;
  const value = examCategory.toLowerCase().trim();
  return def.match.some((m) => value === m || value.includes(m));
}

export const CONTENT_TYPE_LABELS: Record<string, string> = {
  notification: "Notifications",
  result: "Results",
  answer_key: "Answer Keys",
  cutoff: "Cut Offs",
  admit_card: "Admit Cards",
  syllabus: "Syllabus & Pattern",
  news: "Latest Updates",
};

export const HUB_SECTION_LABELS: Record<string, string> = {
  eligibility: "Eligibility",
  syllabus: "Syllabus",
  pattern: "Exam Pattern",
  salary: "Salary & Job Profile",
  cutoff: "Cut Off Trends",
  books: "Best Books",
  faq: "FAQs",
};
