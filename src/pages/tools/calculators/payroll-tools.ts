import { Clock, Wallet, DollarSign, PiggyBank, Briefcase } from "lucide-react";
import type { CalculatorRelatedTool } from "@/components/tools/calculator-page";

export const PAYROLL_TOOLS: (CalculatorRelatedTool & { slug: string; highlight: string })[] = [
  {
    slug: "/calculators/payroll/overtime-pay-calculator",
    title: "Overtime Pay Calculator",
    description: "Work out time-and-a-half, double time and total weekly pay under FLSA rules.",
    url: "/calculators/payroll/overtime-pay-calculator",
    icon: Clock,
    highlight: "FLSA 1.5× and 2× rates",
  },
  {
    slug: "/calculators/payroll/hourly-paycheck-calculator",
    title: "Hourly Paycheck Calculator",
    description: "Estimate net pay per paycheck from your hourly rate after federal tax and FICA.",
    url: "/calculators/payroll/hourly-paycheck-calculator",
    icon: Wallet,
    highlight: "Per-paycheck net pay",
  },
  {
    slug: "/calculators/payroll/salary-to-hourly-calculator",
    title: "Salary to Hourly Calculator",
    description: "Convert an annual salary into hourly, daily, weekly and monthly equivalents.",
    url: "/calculators/payroll/salary-to-hourly-calculator",
    icon: DollarSign,
    highlight: "Salary ↔ hourly both ways",
  },
  {
    slug: "/calculators/payroll/freelance-rate-calculator",
    title: "Freelance Rate Calculator",
    description:
      "Work backwards from your target take-home income to the hourly and day rate you should charge.",
    url: "/calculators/payroll/freelance-rate-calculator",
    icon: Briefcase,
    highlight: "Rate from take-home target",
  },
];

/** Related-tool cards for a calculator page, excluding the current page. */
export function relatedPayrollTools(currentSlug: string): CalculatorRelatedTool[] {
  return PAYROLL_TOOLS.filter((tool) => tool.slug !== currentSlug).map(
    ({ title, description, url, icon }) => ({ title, description, url, icon })
  );
}

export const PIGGY_ICON = PiggyBank;
