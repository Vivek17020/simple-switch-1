import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import { usd, usd0, pct, num } from "@/lib/payroll";
import { relatedPayrollTools } from "./payroll-tools";

const PATH = "/calculators/payroll/freelance-rate-calculator";

/** Self-employment tax: 15.3% on 92.35% of net earnings (simplified, SS cap ignored above base). */
const SELF_EMPLOYMENT_RATE = 0.153;
const SE_TAXABLE_SHARE = 0.9235;

export default function FreelanceRateCalculator() {
  const [targetSalary, setTargetSalary] = useState("85000");
  const [businessExpenses, setBusinessExpenses] = useState("6000");
  const [weeksOff, setWeeksOff] = useState("6");
  const [billableHours, setBillableHours] = useState("25");
  const [profitMargin, setProfitMargin] = useState("10");
  const [effectiveTaxRate, setEffectiveTaxRate] = useState("22");

  const result = useMemo(() => {
    const salary = Math.max(0, num(targetSalary));
    const expenses = Math.max(0, num(businessExpenses));
    const workingWeeks = Math.max(1, 52 - Math.min(51, Math.max(0, num(weeksOff))));
    const hoursPerWeek = Math.max(1, num(billableHours, 25));
    const margin = Math.max(0, num(profitMargin)) / 100;
    const incomeTaxRate = Math.min(0.6, Math.max(0, num(effectiveTaxRate)) / 100);

    // Work backwards: take-home target -> pre-tax revenue needed.
    const combinedTaxRate = incomeTaxRate + SELF_EMPLOYMENT_RATE * SE_TAXABLE_SHARE;
    const preTaxProfitNeeded = salary / Math.max(0.05, 1 - combinedTaxRate);
    const revenueBeforeMargin = preTaxProfitNeeded + expenses;
    const requiredRevenue = revenueBeforeMargin * (1 + margin);

    const billableHoursPerYear = workingWeeks * hoursPerWeek;
    const hourlyRate = requiredRevenue / billableHoursPerYear;

    const selfEmploymentTax = preTaxProfitNeeded * SE_TAXABLE_SHARE * SELF_EMPLOYMENT_RATE;
    const incomeTax = preTaxProfitNeeded * incomeTaxRate;

    return {
      hourlyRate,
      dayRate: hourlyRate * 8,
      weeklyRate: hourlyRate * hoursPerWeek,
      monthlyRevenue: requiredRevenue / 12,
      requiredRevenue,
      billableHoursPerYear,
      workingWeeks,
      selfEmploymentTax,
      incomeTax,
      utilisation: hoursPerWeek / 40,
      employeeEquivalent: salary / 2080,
    };
  }, [targetSalary, businessExpenses, weeksOff, billableHours, profitMargin, effectiveTaxRate]);

  return (
    <CalculatorPage
      metaTitle="Freelance Rate Calculator – Set Your Hourly Rate"
      metaDescription="Free freelance rate calculator. Work backwards from your target take-home income, expenses, billable hours and taxes to the hourly and day rate you should charge."
      path={PATH}
      h1="Freelance Rate Calculator"
      intro="Most freelancers price by guessing. This calculator works backwards instead: start from the income you want to keep, add business expenses, self-employment tax and unbillable time, and it tells you the hourly and day rate that actually gets you there."
      applicationCategory="BusinessApplication"
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Payroll", url: "/calculators/payroll" },
        { label: "Freelance Rate Calculator" },
      ]}
      howTo={{
        name: "How to Calculate Your Freelance Rate",
        description:
          "Set a freelance hourly and day rate from a target take-home income, expenses, billable hours and taxes.",
        steps: [
          {
            name: "Enter your target take-home income",
            text: "The amount you want left in your pocket for the year after tax and business costs.",
          },
          {
            name: "Add annual business expenses",
            text: "Software, hardware, insurance, accounting, coworking, marketing and health coverage.",
          },
          {
            name: "Set your weeks off",
            text: "Vacation, holidays and sick time you will not be invoicing for.",
          },
          {
            name: "Set realistic billable hours per week",
            text: "Most full-time freelancers bill 20 to 30 hours; the rest goes to sales, admin and delivery overhead.",
          },
          {
            name: "Add a profit margin and your tax rate",
            text: "A margin covers slow months and reinvestment; the tax rate is your effective federal (and state) income tax on top of self-employment tax.",
          },
          {
            name: "Read your rate",
            text: "The calculator returns the hourly, day, weekly and monthly numbers you need to hit the target.",
          },
        ],
      }}
      sections={[
        {
          heading: "The freelance rate formula",
          body: (
            <>
              <p>
                An employee salary is not comparable to a freelance rate. An employer also pays half
                your FICA, your equipment, your software, your health insurance and your paid time
                off. As a freelancer, all of that comes out of the same invoice. That is why simply
                dividing a salary by 2,080 hours produces a rate that quietly loses you money.
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                Hourly rate = ((take-home ÷ (1 − tax rate)) + expenses) × (1 + margin) ÷ billable
                hours per year
              </p>
              <p>
                <strong className="text-foreground">Worked example.</strong> You want to keep
                $85,000. With a 22% effective income tax rate plus 15.3% self-employment tax on
                92.35% of net earnings, you need roughly $146,000 of pre-tax profit. Add $6,000 of
                expenses and a 10% margin and you need about $167,000 of revenue. Bill 25 hours a
                week for 46 weeks — 1,150 hours — and your rate is roughly $145 per hour.
              </p>
            </>
          ),
        },
        {
          heading: "Why billable hours matter more than your rate",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                <strong className="text-foreground">Utilisation is rarely above 65%.</strong>{" "}
                Proposals, invoicing, client calls, bookkeeping and marketing are real work you
                cannot invoice.
              </li>
              <li>
                <strong className="text-foreground">Weeks off compound.</strong> Six weeks away cuts
                your billable year by 12% before you have written a single line of scope.
              </li>
              <li>
                <strong className="text-foreground">Scope creep is a rate cut.</strong> Twenty
                unbilled hours on a fixed-price project at $145/hour is $2,900 of margin gone.
              </li>
              <li>
                <strong className="text-foreground">Raise utilisation before raising the rate.</strong>{" "}
                Going from 20 to 25 billable hours a week is a 25% revenue increase with no client
                conversation required.
              </li>
            </ul>
          ),
        },
        {
          heading: "Self-employment tax, explained simply",
          body: (
            <>
              <p>
                Employees split Social Security and Medicare with their employer — 7.65% each. Self
                employed people pay both halves: 15.3% total, applied to 92.35% of net earnings.
                Half of that is deductible against income tax, which softens the blow but does not
                remove it.
              </p>
              <p>
                On top of that sits federal income tax, and state income tax where applicable. If
                you also work hourly as an employee somewhere, run those wages through the{" "}
                <a href="/calculators/payroll/hourly-paycheck-calculator" className="text-primary hover:underline">
                  hourly paycheck calculator
                </a>{" "}
                so you do not double-count Social Security up to the wage base.
              </p>
              <p>
                Most freelancers should be setting aside 25–35% of every payment for quarterly
                estimated taxes. The calculator above already builds those taxes into your rate,
                which is the point — the tax is a cost of doing business, not a surprise in April.
              </p>
            </>
          ),
        },
        {
          heading: "Hourly, day rate or fixed price?",
          body: (
            <>
              <p>
                <strong className="text-foreground">Hourly</strong> protects you on vague scope and
                is easy for clients to compare — which also caps your upside.{" "}
                <strong className="text-foreground">Day rates</strong> suit retained or embedded
                work and reduce time-tracking friction; the calculator shows the eight-hour
                equivalent.{" "}
                <strong className="text-foreground">Fixed price</strong> pays best when you are fast
                and the scope is tight, because your effective hourly rate rises as you get better.
              </p>
              <p>
                Whichever you quote, price it against the hourly figure here. A fixed-price project
                you estimate at 40 hours should never be quoted below 40 × your calculated rate,
                and usually needs a 20–30% buffer for revisions.
              </p>
            </>
          ),
        },
        {
          heading: "Comparing a freelance rate to a salary",
          body: (
            <p>
              A useful sanity check: a rate that is roughly 1.5× to 2× the naive hourly equivalent
              of the salary you are replacing usually lands you in the same place financially. If
              you are moving from a job, convert the old package first with the{" "}
              <a href="/calculators/payroll/salary-to-hourly-calculator" className="text-primary hover:underline">
                salary to hourly calculator
              </a>
              , then compare it against the rate above. Overtime-heavy hourly roles can be checked
              with the{" "}
              <a href="/calculators/payroll/overtime-pay-calculator" className="text-primary hover:underline">
                overtime pay calculator
              </a>
              .
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do I calculate my freelance hourly rate?",
          answer:
            "Start from the income you want to keep, gross it up for self-employment tax (15.3% on 92.35% of net earnings) and income tax, add your annual business expenses and a profit margin, then divide by the hours you can realistically bill in a year — typically 20 to 30 hours a week for 45 to 48 weeks.",
        },
        {
          question: "How many hours a week can a freelancer actually bill?",
          answer:
            "Most full-time freelancers bill 20 to 30 hours a week. The remainder goes to sales, proposals, admin, invoicing and learning. Assuming 40 billable hours is the single most common reason freelance rates end up too low.",
        },
        {
          question: "What profit margin should I add to my freelance rate?",
          answer:
            "A margin of 10% to 20% is common. It covers slow months, bad debt, equipment replacement and reinvestment in your business, and gives you room to discount without going below cost.",
        },
        {
          question: "Should my freelance rate include taxes?",
          answer:
            "Yes. Self-employment tax and income tax are business costs and must be priced in, not absorbed later. This calculator grosses your target take-home up so the rate it returns already covers them.",
        },
        {
          question: "Is a freelance rate the same as a contractor day rate?",
          answer:
            "A day rate is usually the hourly rate times eight, sometimes with a small discount for guaranteed multi-day bookings. This calculator shows both so you can quote whichever the client prefers.",
        },
        {
          question: "Is this freelance rate calculator free?",
          answer:
            "Yes. It is completely free, needs no sign-up, and runs entirely in your browser — nothing you type is uploaded or stored.",
        },
      ]}
      relatedTools={relatedPayrollTools(PATH)}
    >
      <CalculatorShell
        title="Work out the rate you should charge"
        description="Enter your targets — the rate updates instantly."
        inputs={
          <>
            <div className="space-y-2">
              <Label htmlFor="salary">Target take-home income ($/year)</Label>
              <Input
                id="salary"
                type="number"
                min="0"
                step="1000"
                value={targetSalary}
                onChange={(e) => setTargetSalary(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expenses">Annual business expenses ($)</Label>
              <Input
                id="expenses"
                type="number"
                min="0"
                step="500"
                value={businessExpenses}
                onChange={(e) => setBusinessExpenses(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="weeksoff">Weeks off per year</Label>
              <Input
                id="weeksoff"
                type="number"
                min="0"
                max="26"
                step="1"
                value={weeksOff}
                onChange={(e) => setWeeksOff(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="billable">Billable hours per week</Label>
              <Input
                id="billable"
                type="number"
                min="1"
                max="60"
                step="1"
                value={billableHours}
                onChange={(e) => setBillableHours(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="margin">Profit margin (%)</Label>
              <Input
                id="margin"
                type="number"
                min="0"
                max="60"
                step="1"
                value={profitMargin}
                onChange={(e) => setProfitMargin(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="taxrate">Effective income tax rate (%)</Label>
              <Input
                id="taxrate"
                type="number"
                min="0"
                max="60"
                step="1"
                value={effectiveTaxRate}
                onChange={(e) => setEffectiveTaxRate(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Federal plus state, excluding self-employment tax — that is added automatically.
              </p>
            </div>
          </>
        }
        results={
          <>
            <ResultRow label="Billable weeks" value={`${result.workingWeeks} wks`} />
            <ResultRow label="Billable hours / year" value={`${result.billableHoursPerYear.toFixed(0)} hrs`} />
            <ResultRow label="Utilisation vs 40 hrs" value={pct(result.utilisation)} />
            <ResultRow label="Revenue needed" value={usd0(result.requiredRevenue)} />
            <ResultRow label="Self-employment tax" value={usd0(result.selfEmploymentTax)} />
            <ResultRow label="Income tax" value={usd0(result.incomeTax)} />
            <ResultRow label="Day rate (8 hrs)" value={usd(result.dayRate)} />
            <ResultRow label="Weekly billing" value={usd(result.weeklyRate)} />
            <ResultRow label="Monthly revenue target" value={usd0(result.monthlyRevenue)} />
            <ResultRow
              emphasis
              label="Rate you should charge"
              value={`${usd(result.hourlyRate)}/hr`}
              hint={`An employee on ${usd0(num(targetSalary))} earns about ${usd(
                result.employeeEquivalent
              )}/hr — the gap is tax, expenses and unbillable time.`}
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
