import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import { usd, num } from "@/lib/payroll";
import { relatedPayrollTools } from "./payroll-tools";

const PATH = "/calculators/payroll/overtime-pay-calculator";

export default function OvertimePayCalculator() {
  const [hourlyRate, setHourlyRate] = useState("22");
  const [regularHours, setRegularHours] = useState("40");
  const [overtimeHours, setOvertimeHours] = useState("8");
  const [doubleHours, setDoubleHours] = useState("0");
  const [multiplier, setMultiplier] = useState("1.5");

  const result = useMemo(() => {
    const rate = num(hourlyRate);
    const otMultiplier = num(multiplier, 1.5);
    const regular = Math.min(num(regularHours), 168);
    const ot = num(overtimeHours);
    const dt = num(doubleHours);

    const regularPay = rate * regular;
    const overtimeRate = rate * otMultiplier;
    const overtimePay = overtimeRate * ot;
    const doubleTimePay = rate * 2 * dt;
    const total = regularPay + overtimePay + doubleTimePay;
    const totalHours = regular + ot + dt;

    return {
      regularPay,
      overtimeRate,
      overtimePay,
      doubleTimePay,
      total,
      totalHours,
      blended: totalHours > 0 ? total / totalHours : 0,
      annualised: total * 52,
    };
  }, [hourlyRate, regularHours, overtimeHours, doubleHours, multiplier]);

  return (
    <CalculatorPage
      metaTitle="Overtime Pay Calculator – Free Time and a Half Tool"
      metaDescription="Free overtime pay calculator. Enter your hourly rate and overtime hours to see time-and-a-half, double-time and total weekly pay under FLSA rules."
      path={PATH}
      h1="Overtime Pay Calculator"
      intro="Calculate time-and-a-half, double time and your total weekly paycheck in seconds. Built on the federal FLSA rule that non-exempt employees earn at least 1.5× their regular rate for every hour worked beyond 40 in a workweek."
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Payroll", url: "/calculators/payroll" },
        { label: "Overtime Pay Calculator" },
      ]}
      howTo={{
        name: "How to Calculate Overtime Pay",
        description: "Calculate overtime pay from an hourly rate and weekly hours worked.",
        steps: [
          { name: "Enter your hourly rate", text: "Use your regular rate of pay before any taxes are deducted." },
          { name: "Enter regular hours", text: "Hours worked up to 40 in the workweek." },
          { name: "Enter overtime hours", text: "Every hour worked beyond 40 in the same workweek." },
          { name: "Set the multiplier", text: "1.5 is the federal minimum; some contracts or states use a higher rate." },
          { name: "Read your totals", text: "The calculator shows overtime rate, overtime pay and total gross weekly pay instantly." },
        ],
      }}
      sections={[
        {
          heading: "How overtime pay is calculated",
          body: (
            <>
              <p>
                The formula is simple once you separate the two pay rates. Regular pay is your hourly
                rate multiplied by hours up to 40. Overtime pay is your hourly rate multiplied by the
                overtime premium (1.5 under federal law) multiplied by every hour past 40.
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                Total pay = (rate × regular hours) + (rate × 1.5 × overtime hours)
              </p>
              <p>
                <strong className="text-foreground">Worked example.</strong> At $22/hour with 48 hours
                worked: regular pay is 40 × $22 = $880. The overtime rate is $22 × 1.5 = $33, so
                8 overtime hours add $264. Total gross pay for the week is $1,144, and the blended
                effective rate across all 48 hours is $23.83.
              </p>
            </>
          ),
        },
        {
          heading: "FLSA rules every hourly worker should know",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                Overtime is calculated per <strong className="text-foreground">workweek</strong> — a
                fixed, recurring 168-hour period. Employers cannot average two weeks together to avoid
                paying it.
              </li>
              <li>
                The threshold is 40 hours actually worked. Paid holidays, vacation and sick hours
                usually do not count toward the 40 unless your employer or state says otherwise.
              </li>
              <li>
                Your "regular rate" is not always your base rate. Non-discretionary bonuses, shift
                differentials and commissions must be folded in before the 1.5× premium is applied.
              </li>
              <li>
                There is no federal requirement for extra pay on weekends or nights — the premium is
                driven by hours, not by which day you worked them.
              </li>
              <li>
                Salaried does not automatically mean exempt. Employees below the salary threshold who
                fail the duties test are still entitled to overtime.
              </li>
            </ul>
          ),
        },
        {
          heading: "Daily overtime and double time by state",
          body: (
            <>
              <p>
                Federal law sets a floor, not a ceiling. Several states are more generous, and where
                state and federal rules differ the employee gets whichever is better.
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>
                  <strong className="text-foreground">California:</strong> 1.5× after 8 hours in a day
                  and for the first 8 hours of a 7th consecutive workday; 2× after 12 hours in a day
                  and after 8 hours on that 7th day.
                </li>
                <li>
                  <strong className="text-foreground">Alaska and Nevada:</strong> daily overtime after
                  8 hours in a workday under defined conditions.
                </li>
                <li>
                  <strong className="text-foreground">Colorado:</strong> 1.5× after 12 hours in a day
                  or 12 consecutive hours, in addition to the 40-hour weekly rule.
                </li>
                <li>
                  <strong className="text-foreground">Union contracts:</strong> frequently add double
                  time for holidays or long shifts regardless of state law.
                </li>
              </ul>
              <p>
                Use the double-time field above to model these situations alongside standard
                time-and-a-half hours.
              </p>
            </>
          ),
        },
        {
          heading: "Common overtime mistakes that cost money",
          body: (
            <>
              <p>
                <strong className="text-foreground">Forgetting the bonus.</strong> If you earned a
                $200 production bonus in a 48-hour week, that bonus increases your regular rate, and
                the overtime premium must be recalculated on the higher rate.
              </p>
              <p>
                <strong className="text-foreground">Comp time in the private sector.</strong> Private
                employers generally cannot swap overtime pay for future time off. That option is
                limited to public-sector employers.
              </p>
              <p>
                <strong className="text-foreground">Off-the-clock work.</strong> Pre-shift setup,
                mandatory training, and answering work messages after hours are usually compensable
                and count toward the 40-hour threshold.
              </p>
              <p>
                <strong className="text-foreground">Misclassification.</strong> Being paid a salary or
                being called a "manager" does not by itself remove overtime eligibility.
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do I calculate time and a half?",
          answer:
            "Multiply your regular hourly rate by 1.5, then multiply that overtime rate by the number of hours you worked beyond 40 in the workweek. At $20/hour, time and a half is $30/hour, so 6 overtime hours pay $180 on top of your regular wages.",
        },
        {
          question: "Is overtime calculated daily or weekly?",
          answer:
            "Federal FLSA overtime is weekly — anything over 40 hours in a single workweek. Some states, including California, Alaska, Nevada and Colorado, also require daily overtime after 8 or 12 hours in a day. Where both apply, you receive the more favourable calculation.",
        },
        {
          question: "Do bonuses change my overtime rate?",
          answer:
            "Yes. Non-discretionary bonuses, shift differentials and commissions must be included in your regular rate before the 1.5 multiplier is applied. Only truly discretionary gifts can be excluded.",
        },
        {
          question: "Is overtime pay taxed at a higher rate?",
          answer:
            "Overtime is taxed as ordinary income at the same rates as regular wages. It can look like more tax was withheld because a larger paycheck makes withholding tables project a higher annual income, but any excess is reconciled when you file your return.",
        },
        {
          question: "Can salaried employees get overtime?",
          answer:
            "Yes. Salaried employees are entitled to overtime unless they meet both the salary threshold and the executive, administrative, professional, computer or outside-sales duties test. Job title alone does not determine exemption.",
        },
        {
          question: "What is double time and when does it apply?",
          answer:
            "Double time pays twice your regular rate. It is not required by federal law. It typically comes from state law (California after 12 hours in a day) or from a union or employment contract covering holidays and long shifts.",
        },
        {
          question: "Does paid time off count toward the 40-hour overtime threshold?",
          answer:
            "Generally no. The FLSA counts hours actually worked, so paid holidays, vacation and sick leave usually do not push you over 40 hours unless your employer's policy or state law is more generous.",
        },
        {
          question: "Is this overtime calculator free to use?",
          answer:
            "Yes, it is completely free, requires no sign-up, and runs entirely in your browser — none of the numbers you enter are sent to a server or stored.",
        },
      ]}
      relatedTools={relatedPayrollTools(PATH)}
    >
      <CalculatorShell
        title="Calculate your overtime pay"
        description="Enter your rate and hours — results update instantly."
        inputs={
          <>
            <div className="space-y-2">
              <Label htmlFor="rate">Hourly rate ($)</Label>
              <Input id="rate" type="number" min="0" step="0.25" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="regular">Regular hours this week</Label>
              <Input id="regular" type="number" min="0" step="0.5" value={regularHours} onChange={(e) => setRegularHours(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ot">Overtime hours</Label>
              <Input id="ot" type="number" min="0" step="0.5" value={overtimeHours} onChange={(e) => setOvertimeHours(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="multiplier">Overtime multiplier</Label>
              <Input id="multiplier" type="number" min="1" step="0.1" value={multiplier} onChange={(e) => setMultiplier(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dt">Double-time hours (optional)</Label>
              <Input id="dt" type="number" min="0" step="0.5" value={doubleHours} onChange={(e) => setDoubleHours(e.target.value)} />
            </div>
          </>
        }
        results={
          <>
            <ResultRow label="Overtime rate" value={`${usd(result.overtimeRate)}/hr`} />
            <ResultRow label="Regular pay" value={usd(result.regularPay)} />
            <ResultRow label="Overtime pay" value={usd(result.overtimePay)} />
            {result.doubleTimePay > 0 && <ResultRow label="Double-time pay" value={usd(result.doubleTimePay)} />}
            <ResultRow label="Total hours" value={`${result.totalHours.toFixed(1)} hrs`} />
            <ResultRow label="Blended rate" value={`${usd(result.blended)}/hr`} />
            <ResultRow
              emphasis
              label="Total gross pay this week"
              value={usd(result.total)}
              hint={`About ${usd(result.annualised)} a year at this pace, before taxes.`}
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
