export type ClassStage = "junior" | "middle" | "board" | "senior";

export const STAGES: Record<ClassStage, { title: string; range: [number, number]; blurb: string; parentFocus: string }> = {
  junior: {
    title: "Junior Desk (Class 1–5)",
    range: [1, 5],
    blurb: "Printable worksheets, phonics, mental maths and Olympiad foundations.",
    parentFocus: "Daily practice habits and printable packs for home learning.",
  },
  middle: {
    title: "Middle School (Class 6–8)",
    range: [6, 8],
    blurb: "NCERT chapter notes, science concepts and Olympiad preparation.",
    parentFocus: "Strong basics before board years, plus Olympiad and NTSE foundations.",
  },
  board: {
    title: "Board Prep (Class 9–10)",
    range: [9, 10],
    blurb: "CBSE/ICSE sample papers, formula sheets, previous year papers and marks tools.",
    parentFocus: "Board exam dates, syllabus changes and the right practice books.",
  },
  senior: {
    title: "Senior Secondary (Class 11–12)",
    range: [11, 12],
    blurb: "Science, Commerce and Arts streams, JEE/NEET/CUET timelines and best books.",
    parentFocus: "Stream choice, entrance exams, coaching comparisons and college planning.",
  },
};

export const stageForClass = (n: number): ClassStage =>
  n <= 5 ? "junior" : n <= 8 ? "middle" : n <= 10 ? "board" : "senior";

export const CLASS_SUBJECTS: Record<ClassStage, string[]> = {
  junior: ["maths", "english", "hindi", "evs", "general"],
  middle: ["maths", "science", "english", "social-science", "hindi", "general"],
  board: ["maths", "science", "english", "social-science", "hindi", "general"],
  senior: ["physics", "chemistry", "maths", "biology", "accountancy", "economics", "english", "general"],
};

export const RESOURCE_TYPES: Record<string, string> = {
  free_pdf: "Free PDF",
  worksheet: "Worksheet",
  notes: "Notes",
  paid_pack: "Premium Pack",
  book: "Recommended Book",
  coaching: "Coaching / Demo Class",
  app: "Learning App",
};

export const BOARDS = ["all", "cbse", "icse", "state"];

export const prettySubject = (s: string) =>
  s.split("-").map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" ");
