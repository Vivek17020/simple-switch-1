export type Category = "GEN" | "EWS" | "OBC" | "SC" | "ST";

export interface ExamRule {
  id: string;
  name: string;
  minAge: number;
  maxAge: number;
  /** Month (1-12) and day of the age cutoff date in the exam year. */
  cutoff: [number, number];
  /** Years added to max age per category. */
  relax: Record<Category, number>;
  pwbdRelax: number;
  /** Max attempts per category; null = no limit. */
  attempts?: Record<Category, number | null>;
  pwbdAttempts?: Record<Category, number | null>;
}

const STD = { GEN: 0, EWS: 0, OBC: 3, SC: 5, ST: 5 } as const;

export const EXAMS: ExamRule[] = [
  {
    id: "upsc-cse", name: "UPSC Civil Services (IAS/IPS)", minAge: 21, maxAge: 32, cutoff: [8, 1],
    relax: { ...STD }, pwbdRelax: 10,
    attempts: { GEN: 6, EWS: 6, OBC: 9, SC: null, ST: null },
    pwbdAttempts: { GEN: 9, EWS: 9, OBC: 9, SC: null, ST: null },
  },
  { id: "ssc-cgl", name: "SSC CGL", minAge: 18, maxAge: 32, cutoff: [8, 1], relax: { ...STD }, pwbdRelax: 10 },
  { id: "ssc-chsl", name: "SSC CHSL", minAge: 18, maxAge: 27, cutoff: [8, 1], relax: { ...STD }, pwbdRelax: 10 },
  { id: "ssc-gd", name: "SSC GD Constable", minAge: 18, maxAge: 23, cutoff: [1, 1], relax: { ...STD }, pwbdRelax: 0 },
  { id: "rrb-ntpc", name: "RRB NTPC (Graduate)", minAge: 18, maxAge: 33, cutoff: [1, 1], relax: { ...STD }, pwbdRelax: 10 },
  { id: "ibps-po", name: "IBPS PO", minAge: 20, maxAge: 30, cutoff: [8, 1], relax: { ...STD }, pwbdRelax: 10 },
  { id: "sbi-po", name: "SBI PO", minAge: 21, maxAge: 30, cutoff: [4, 1], relax: { ...STD }, pwbdRelax: 10 },
];

export function ageOn(dob: Date, on: Date) {
  let y = on.getFullYear() - dob.getFullYear();
  let m = on.getMonth() - dob.getMonth();
  let d = on.getDate() - dob.getDate();
  if (d < 0) { m -= 1; d += new Date(on.getFullYear(), on.getMonth(), 0).getDate(); }
  if (m < 0) { y -= 1; m += 12; }
  return { years: y, months: m, days: d };
}

export interface EligibilityResult {
  exam: ExamRule;
  cutoffDate: Date;
  age: { years: number; months: number; days: number };
  upperAge: number;
  eligible: boolean;
  reason: string;
  attemptsAllowed: number | null | undefined;
  attemptsLeft: number | null | undefined;
  /** Last exam year you can still sit by age. */
  lastYear: number;
}

export function checkEligibility(
  exam: ExamRule, dob: Date, examYear: number, category: Category, pwbd: boolean, attemptsUsed = 0,
): EligibilityResult {
  const cutoffDate = new Date(examYear, exam.cutoff[0] - 1, exam.cutoff[1]);
  const age = ageOn(dob, cutoffDate);
  const upperAge = exam.maxAge + exam.relax[category] + (pwbd ? exam.pwbdRelax : 0);
  const tooYoung = age.years < exam.minAge;

  // Rule: you must not have crossed upperAge on the cutoff date (i.e. completed years <= upperAge).
  const overAge = age.years > upperAge;
  const attemptsAllowed = exam.attempts ? (pwbd ? exam.pwbdAttempts![category] : exam.attempts[category]) : undefined;
  const attemptsLeft = attemptsAllowed == null ? attemptsAllowed : Math.max(0, attemptsAllowed - attemptsUsed);
  const noAttempts = attemptsLeft === 0;
  const eligible = !tooYoung && !overAge && !noAttempts;

  const reason = tooYoung ? `Minimum age is ${exam.minAge}.`
    : overAge ? `Upper age limit for you is ${upperAge}.`
    : noAttempts ? "All permitted attempts used."
    : `Eligible (age limit ${exam.minAge}–${upperAge}).`;
  const lastYear = examYear + (upperAge - age.years);
  return { exam, cutoffDate, age, upperAge, eligible, reason, attemptsAllowed, attemptsLeft, lastYear };
}
