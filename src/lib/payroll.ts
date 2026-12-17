/**
 * Shared US payroll math used by the payroll calculators.
 *
 * Figures follow the 2026 federal tax year (IRS inflation-adjusted amounts) and
 * are intended as estimates only — state and local taxes, pre-tax benefits and
 * employer-specific withholding rules are handled separately by each tool.
 */

export type FilingStatus = "single" | "married" | "head";

interface Bracket {
  rate: number;
  upTo: number;
}

export const STANDARD_DEDUCTION_2026: Record<FilingStatus, number> = {
  single: 16100,
  married: 32200,
  head: 24150,
};

const BRACKETS_2026: Record<FilingStatus, Bracket[]> = {
  single: [
    { rate: 0.1, upTo: 12400 },
    { rate: 0.12, upTo: 50400 },
    { rate: 0.22, upTo: 105700 },
    { rate: 0.24, upTo: 201775 },
    { rate: 0.32, upTo: 256225 },
    { rate: 0.35, upTo: 640600 },
    { rate: 0.37, upTo: Infinity },
  ],
  married: [
    { rate: 0.1, upTo: 24800 },
    { rate: 0.12, upTo: 100800 },
    { rate: 0.22, upTo: 211400 },
    { rate: 0.24, upTo: 403550 },
    { rate: 0.32, upTo: 512450 },
    { rate: 0.35, upTo: 768700 },
    { rate: 0.37, upTo: Infinity },
  ],
  head: [
    { rate: 0.1, upTo: 17700 },
    { rate: 0.12, upTo: 67450 },
    { rate: 0.22, upTo: 105700 },
    { rate: 0.24, upTo: 201750 },
    { rate: 0.32, upTo: 256200 },
    { rate: 0.35, upTo: 640600 },
    { rate: 0.37, upTo: Infinity },
  ],
};

export const SOCIAL_SECURITY_RATE = 0.062;
export const SOCIAL_SECURITY_WAGE_BASE = 184500;
export const MEDICARE_RATE = 0.0145;
export const ADDITIONAL_MEDICARE_RATE = 0.009;
export const ADDITIONAL_MEDICARE_THRESHOLD: Record<FilingStatus, number> = {
  single: 200000,
  married: 250000,
  head: 200000,
};

export const PAY_FREQUENCIES = [
  { value: "weekly", label: "Weekly (52 / yr)", periods: 52 },
  { value: "biweekly", label: "Bi-weekly (26 / yr)", periods: 26 },
  { value: "semimonthly", label: "Semi-monthly (24 / yr)", periods: 24 },
  { value: "monthly", label: "Monthly (12 / yr)", periods: 12 },
  { value: "annual", label: "Annually (1 / yr)", periods: 1 },
] as const;

export type PayFrequency = (typeof PAY_FREQUENCIES)[number]["value"];

export function periodsPerYear(frequency: PayFrequency): number {
  return PAY_FREQUENCIES.find((f) => f.value === frequency)?.periods ?? 26;
}

/** Progressive federal income tax on annual taxable income. */
export function federalIncomeTax(taxableIncome: number, status: FilingStatus): number {
  if (taxableIncome <= 0) return 0;
  let tax = 0;
  let previousCap = 0;
  for (const bracket of BRACKETS_2026[status]) {
    const taxableInBracket = Math.min(taxableIncome, bracket.upTo) - previousCap;
    if (taxableInBracket > 0) tax += taxableInBracket * bracket.rate;
    previousCap = bracket.upTo;
    if (taxableIncome <= bracket.upTo) break;
  }
  return tax;
}

/** Employee-side Social Security + Medicare (FICA) on annual gross wages. */
export function ficaTax(grossWages: number, status: FilingStatus) {
  const socialSecurity = Math.min(grossWages, SOCIAL_SECURITY_WAGE_BASE) * SOCIAL_SECURITY_RATE;
  const medicare = grossWages * MEDICARE_RATE;
  const additionalMedicare =
    Math.max(0, grossWages - ADDITIONAL_MEDICARE_THRESHOLD[status]) * ADDITIONAL_MEDICARE_RATE;
  return {
    socialSecurity,
    medicare: medicare + additionalMedicare,
    total: socialSecurity + medicare + additionalMedicare,
  };
}

export function marginalRate(taxableIncome: number, status: FilingStatus): number {
  for (const bracket of BRACKETS_2026[status]) {
    if (taxableIncome <= bracket.upTo) return bracket.rate;
  }
  return 0.37;
}

export const usd = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);

export const usd0 = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

export const pct = (value: number) => `${(value * 100).toFixed(1)}%`;

export const num = (raw: string, fallback = 0) => {
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};
