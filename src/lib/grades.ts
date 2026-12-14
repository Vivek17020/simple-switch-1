/**
 * Shared grade / GPA math used by the student calculators.
 *
 * All functions are pure and run client-side; nothing a student types leaves
 * the browser.
 */

export function num(value: string, fallback = 0): number {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Percentage formatted to one decimal, e.g. "87.5%". */
export function pctText(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

/** Standard US 4.0 unweighted letter-grade scale. */
export const LETTER_POINTS: Record<string, number> = {
  "A+": 4.0,
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  "D+": 1.3,
  D: 1.0,
  "D-": 0.7,
  F: 0.0,
};

export const LETTER_OPTIONS = Object.keys(LETTER_POINTS);

/** Course types for weighted high-school GPA (extra quality points). */
export const COURSE_WEIGHTS = {
  regular: { label: "Regular", bonus: 0 },
  honors: { label: "Honors", bonus: 0.5 },
  ap: { label: "AP / IB", bonus: 1 },
} as const;

export type CourseType = keyof typeof COURSE_WEIGHTS;

/** Convert a percentage score to the usual US letter grade. */
export function percentToLetter(percent: number): string {
  if (percent >= 97) return "A+";
  if (percent >= 93) return "A";
  if (percent >= 90) return "A-";
  if (percent >= 87) return "B+";
  if (percent >= 83) return "B";
  if (percent >= 80) return "B-";
  if (percent >= 77) return "C+";
  if (percent >= 73) return "C";
  if (percent >= 70) return "C-";
  if (percent >= 67) return "D+";
  if (percent >= 63) return "D";
  if (percent >= 60) return "D-";
  return "F";
}

/** Convert a percentage score to 4.0-scale grade points. */
export function percentToPoints(percent: number): number {
  return LETTER_POINTS[percentToLetter(percent)] ?? 0;
}

export interface GpaCourse {
  id: string;
  name: string;
  grade: string;
  credits: string;
  type?: CourseType;
}

export interface GpaResult {
  gpa: number;
  totalCredits: number;
  totalPoints: number;
  counted: number;
}

/** Credit-weighted GPA. Pass `weighted` to add honors/AP quality points. */
export function calculateGpa(courses: GpaCourse[], weighted = false): GpaResult {
  let totalPoints = 0;
  let totalCredits = 0;
  let counted = 0;

  for (const course of courses) {
    const base = LETTER_POINTS[course.grade];
    if (base === undefined) continue;
    const credits = Math.max(0, num(course.credits));
    if (credits <= 0) continue;
    const bonus =
      weighted && base > 0 ? COURSE_WEIGHTS[course.type ?? "regular"].bonus : 0;
    totalPoints += (base + bonus) * credits;
    totalCredits += credits;
    counted += 1;
  }

  return {
    gpa: totalCredits > 0 ? totalPoints / totalCredits : 0,
    totalCredits,
    totalPoints,
    counted,
  };
}

export interface WeightedCategory {
  id: string;
  name: string;
  score: string;
  weight: string;
}

export interface WeightedResult {
  overall: number;
  totalWeight: number;
  remainingWeight: number;
  letter: string;
}

/** Category-weighted course average (homework 20%, exams 40%, ...). */
export function calculateWeightedAverage(categories: WeightedCategory[]): WeightedResult {
  let weighted = 0;
  let totalWeight = 0;

  for (const category of categories) {
    const weight = Math.max(0, num(category.weight));
    if (weight <= 0) continue;
    const score = clamp(num(category.score), 0, 200);
    weighted += score * weight;
    totalWeight += weight;
  }

  const overall = totalWeight > 0 ? weighted / totalWeight : 0;
  return {
    overall,
    totalWeight,
    remainingWeight: Math.max(0, 100 - totalWeight),
    letter: percentToLetter(overall),
  };
}

/**
 * Score required on the final exam to reach a target course grade.
 * required = (target − current × (1 − w)) / w, where w is the final's weight.
 */
export function requiredFinalScore(
  currentGrade: number,
  targetGrade: number,
  finalWeight: number
): number {
  const w = clamp(finalWeight, 0.0001, 1);
  return (targetGrade - currentGrade * (1 - w)) / w;
}
