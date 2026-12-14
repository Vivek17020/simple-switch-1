import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import { num, usd, usd0 } from "@/lib/payroll";
import { relatedPayrollTools } from "./payroll-tools";

const PATH = "/calculators/payroll/salary-to-hourly-calculator";

export default function SalaryToHourlyCalculator() {
  const [mode, setMode] = useState<"toHourly" | "toSalary">("toHourly");
  const [salary, setSalary] = useState("60000");
  const [hourly, setHourly] = useState("30");
  const [hoursPerWeek, setHoursPerWeek] = useState("40");
  const [weeksPerYear, setWeeksPerYear] = useState("52");
  const [unpaidLeave, setUnpaidLeave] = useState("0");

  const result = useMemo(() => {
    const hpw = Math.max(num(hoursPerWeek), 0.01);
    const weeks = Math.max(num(weeksPerYear) - num(unpaidLeave), 0.01);
    const annualHours = hpw * weeks;

    const annual = mode === "toHourly" ? num(salary) : num(hourly) * annualHours;
    const hourlyRate = annual / annualHours;

    return {
      annual,
      hourlyRate,
      annualHours,
      daily: hourlyRate * (hpw / 5),
      weekly: hourlyRate * hpw,
      biweekly: hourlyRate * hpw * 2,
      monthly: annual / 12,
    };
  }, [mode, salary, hourly, hoursPerWeek, weeksPerYear, unpaidLeave]);

  return (
    <CalculatorPage
      metaTitle="Salary to Hourly Calculator – Convert Pay Instantly"
      metaDescription="Convert an annual salary to an hourly wage, or an hourly wage to a yearly salary. See daily, weekly, bi-weekly and monthly equivalents with custom hours per week."
      path={PATH}
      h1="Salary to Hourly Calculator"
      intro="Convert an annual salary into an hourly wage — or work backwards from an hourly rate to a yearly salary. Adjust hours per week and unpaid time off to compare two job offers on identical terms."
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Payroll", url: "/calculators/payroll" },
        { label: "Salary to Hourly Calculator" },
      ]}
      howTo={{
        name: "How to Convert Salary to Hourly Pay",
        description: "Convert between annual salary and hourly wage in both directions.",
        steps: [
          { name: "Pick a direction", text: "Choose salary → hourly or hourly → salary." },
          { name: "Enter the amount", text: "Type your annual salary or your hourly rate." },
          { name: "Set hours per week", text: "Use the hours you genuinely work, not just the contracted 40." },
          { name: "Adjust weeks worked", text: "Subtract any unpaid weeks off to get an honest comparison." },
          { name: "Compare the equivalents", text: "Read hourly, daily, weekly, bi-weekly and monthly figures side by side." },
        ],
      }}
      sections={[
        {
          heading: "The salary to hourly formula",
          body: (
            <>
              <p>
                Divide your annual salary by the number of hours you actually work in a year. The
                common shortcut assumes 40 hours a week for 52 weeks — 2,080 hours.
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                Hourly rate = annual salary ÷ (hours per week × weeks worked per year)
              </p>
              <p>
                A $60,000 salary works out to $28.85/hour at 2,080 hours. Work 50 hours a week instead
                and the same salary drops to $23.08/hour — a 20% pay cut that never appears on your
                offer letter. Reverse the calculation and $30/hour full-time is $62,400 a year.
              </p>
            </>
          ),
        },
        {
          heading: "Quick reference: salary to hourly at 2,080 hours",
          body: (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border border-border rounded-md">
                <thead className="bg-muted">
                  <tr>
                    <th className="text-left p-3 font-semibold text-foreground">Annual salary</th>
                    <th className="text-left p-3 font-semibold text-foreground">Hourly</th>
                    <th className="text-left p-3 font-semibold text-foreground">Weekly</th>
                    <th className="text-left p-3 font-semibold text-foreground">Monthly</th>
                  </tr>
                </thead>
                <tbody>
                  {[30000, 40000, 50000, 60000, 75000, 90000, 100000, 120000].map((s) => (
                    <tr key={s} className="border-t border-border">
                      <td className="p-3 text-foreground">{usd0(s)}</td>
                      <td className="p-3">{usd(s / 2080)}</td>
                      <td className="p-3">{usd0(s / 52)}</td>
                      <td className="p-3">{usd0(s / 12)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ),
        },
        {
          heading: "Salaried vs hourly: what the rate hides",
          body: (
            <>
              <p>
                An hourly rate and a salary can look identical on paper and be very different in
                practice. Before comparing offers, price in the parts that never show up in the
                headline number.
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li><strong className="text-foreground">Overtime eligibility.</strong> Hourly non-exempt workers are paid 1.5× beyond 40 hours; exempt salaried staff usually are not.</li>
                <li><strong className="text-foreground">Paid time off.</strong> Salaried roles typically keep paying through holidays; hourly roles may not.</li>
                <li><strong className="text-foreground">Benefits value.</strong> Employer health premiums, retirement match and bonuses can add 20–30% on top of base pay.</li>
                <li><strong className="text-foreground">Hour creep.</strong> Salaried roles that quietly expect 50–55 hours dilute the effective hourly rate substantially.</li>
              </ul>
            </>
          ),
        },
        {
          heading: "Using this for contract and freelance rates",
          body: (
            <p>
              Contractors should not convert a salary one-for-one. A W-2 employee's employer covers
              half of FICA, health insurance and paid leave. As a 1099 contractor you absorb all of
              it, so a common rule of thumb is to take the salary-equivalent hourly rate and add
              25–50%. Our freelance rate calculator models that gap explicitly, including
              self-employment tax and non-billable hours.
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do I convert my salary to an hourly rate?",
          answer:
            "Divide your annual salary by the hours you work in a year. For a standard full-time schedule that is 2,080 hours (40 hours × 52 weeks), so a $60,000 salary equals about $28.85 per hour.",
        },
        {
          question: "How many work hours are in a year?",
          answer:
            "2,080 hours is the standard full-time figure. Subtracting two weeks of unpaid leave gives 2,000 hours, and a 37.5-hour week over 52 weeks gives 1,950 hours.",
        },
        {
          question: "What is $30 an hour annually?",
          answer:
            "$30 per hour is $62,400 a year at 40 hours a week for 52 weeks, which is $5,200 a month and $2,400 bi-weekly before taxes.",
        },
        {
          question: "What hourly rate equals a $50,000 salary?",
          answer:
            "About $24.04 per hour at 2,080 hours a year. If the role actually requires 45 hours a week, the effective rate falls to roughly $21.37.",
        },
        {
          question: "Should I include paid time off in the conversion?",
          answer:
            "For salaried roles yes — you are paid for those weeks, so keep 52 weeks. For hourly roles where time off is unpaid, subtract those weeks to get your true annual earnings.",
        },
        {
          question: "Is a higher hourly rate always better than a salary?",
          answer:
            "Not necessarily. Compare total compensation: overtime eligibility, paid leave, health insurance, retirement match and job stability often outweigh a modest difference in the headline rate.",
        },
      ]}
      relatedTools={relatedPayrollTools(PATH)}
    >
      <CalculatorShell
        title="Convert your pay"
        description="Switch direction and adjust hours to match your real schedule."
        inputs={
          <>
            <Tabs value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="toHourly">Salary → Hourly</TabsTrigger>
                <TabsTrigger value="toSalary">Hourly → Salary</TabsTrigger>
              </TabsList>
            </Tabs>

            {mode === "toHourly" ? (
              <div className="space-y-2">
                <Label htmlFor="salary">Annual salary ($)</Label>
                <Input id="salary" type="number" min="0" step="1000" value={salary} onChange={(e) => setSalary(e.target.value)} />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="hourly">Hourly rate ($)</Label>
                <Input id="hourly" type="number" min="0" step="0.25" value={hourly} onChange={(e) => setHourly(e.target.value)} />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="hpw">Hours per week</Label>
              <Input id="hpw" type="number" min="1" step="0.5" value={hoursPerWeek} onChange={(e) => setHoursPerWeek(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="weeks">Weeks per year</Label>
                <Input id="weeks" type="number" min="1" max="52" step="1" value={weeksPerYear} onChange={(e) => setWeeksPerYear(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="unpaid">Unpaid weeks off</Label>
                <Input id="unpaid" type="number" min="0" max="52" step="1" value={unpaidLeave} onChange={(e) => setUnpaidLeave(e.target.value)} />
              </div>
            </div>
          </>
        }
        results={
          <>
            <ResultRow label="Hours worked per year" value={`${result.annualHours.toFixed(0)} hrs`} />
            <ResultRow label="Daily (per 5-day week)" value={usd(result.daily)} />
            <ResultRow label="Weekly" value={usd(result.weekly)} />
            <ResultRow label="Bi-weekly" value={usd(result.biweekly)} />
            <ResultRow label="Monthly" value={usd(result.monthly)} />
            <ResultRow
              emphasis
              label={mode === "toHourly" ? "Equivalent hourly rate" : "Equivalent annual salary"}
              value={mode === "toHourly" ? `${usd(result.hourlyRate)}/hr` : usd0(result.annual)}
              hint={
                mode === "toHourly"
                  ? `Based on ${usd0(result.annual)} a year.`
                  : `Based on ${usd(result.hourlyRate)} an hour.`
              }
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
