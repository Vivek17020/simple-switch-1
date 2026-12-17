import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import {
  FilingStatus,
  PAY_FREQUENCIES,
  PayFrequency,
  STANDARD_DEDUCTION_2026,
  federalIncomeTax,
  ficaTax,
  num,
  pct,
  periodsPerYear,
  usd,
} from "@/lib/payroll";
import { relatedPayrollTools } from "./payroll-tools";

const PATH = "/calculators/payroll/hourly-paycheck-calculator";

export default function HourlyPaycheckCalculator() {
  const [rate, setRate] = useState("25");
  const [hours, setHours] = useState("40");
  const [otHours, setOtHours] = useState("0");
  const [frequency, setFrequency] = useState<PayFrequency>("biweekly");
  const [status, setStatus] = useState<FilingStatus>("single");
  const [stateRate, setStateRate] = useState("0");
  const [retirement, setRetirement] = useState("0");

  const result = useMemo(() => {
    const periods = periodsPerYear(frequency);
    const weeksPerPeriod = 52 / periods;
    const grossPerPeriod =
      (num(rate) * num(hours) + num(rate) * 1.5 * num(otHours)) * weeksPerPeriod;
    const annualGross = grossPerPeriod * periods;

    const retirementPct = num(retirement) / 100;
    const retirementAnnual = annualGross * retirementPct;
    const taxable = Math.max(0, annualGross - retirementAnnual - STANDARD_DEDUCTION_2026[status]);

    const federal = federalIncomeTax(taxable, status);
    const fica = ficaTax(annualGross, status);
    const stateTax = annualGross * (num(stateRate) / 100);
    const totalTax = federal + fica.total + stateTax;
    const annualNet = annualGross - totalTax - retirementAnnual;

    return {
      grossPerPeriod,
      annualGross,
      federal: federal / periods,
      socialSecurity: fica.socialSecurity / periods,
      medicare: fica.medicare / periods,
      stateTax: stateTax / periods,
      retirement: retirementAnnual / periods,
      netPerPeriod: annualNet / periods,
      annualNet,
      effectiveRate: annualGross > 0 ? totalTax / annualGross : 0,
    };
  }, [rate, hours, otHours, frequency, status, stateRate, retirement]);

  return (
    <CalculatorPage
      metaTitle="Hourly Paycheck Calculator – Net Pay After Taxes"
      metaDescription="Free hourly paycheck calculator. Enter your hourly rate and hours to estimate net take-home pay per paycheck after federal income tax, Social Security, Medicare and 401(k)."
      path={PATH}
      h1="Hourly Paycheck Calculator"
      intro="Turn an hourly rate into the number that actually lands in your bank account. This calculator estimates federal income tax withholding, Social Security, Medicare, optional state tax and 401(k) contributions for the 2026 tax year."
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Payroll", url: "/calculators/payroll" },
        { label: "Hourly Paycheck Calculator" },
      ]}
      howTo={{
        name: "How to Calculate Your Hourly Paycheck",
        description: "Estimate net pay per paycheck from an hourly wage.",
        steps: [
          { name: "Enter your hourly rate", text: "Your base pay before deductions." },
          { name: "Add weekly hours", text: "Regular hours plus any overtime hours paid at 1.5×." },
          { name: "Choose your pay frequency", text: "Weekly, bi-weekly, semi-monthly or monthly." },
          { name: "Select filing status", text: "Single, married filing jointly, or head of household." },
          { name: "Add state tax and 401(k)", text: "Enter your state's effective rate and retirement contribution percentage." },
          { name: "Review your net pay", text: "The breakdown shows every deduction and your final take-home amount." },
        ],
      }}
      sections={[
        {
          heading: "Gross pay vs net pay",
          body: (
            <>
              <p>
                Gross pay is your hourly rate multiplied by hours worked. Net pay — take-home pay — is
                what remains after mandatory taxes and voluntary deductions. The gap is usually
                20–33% for hourly workers, depending on income level and state.
              </p>
              <p>Deductions from a typical hourly paycheck:</p>
              <ul className="list-disc list-inside space-y-2">
                <li><strong className="text-foreground">Federal income tax</strong> — progressive, based on your W-4 and annualised earnings.</li>
                <li><strong className="text-foreground">Social Security</strong> — 6.2% of wages up to the annual wage base.</li>
                <li><strong className="text-foreground">Medicare</strong> — 1.45% of all wages, plus 0.9% above $200,000.</li>
                <li><strong className="text-foreground">State and local income tax</strong> — 0% in nine states, above 10% at the top in California and New York City.</li>
                <li><strong className="text-foreground">Pre-tax benefits</strong> — 401(k), HSA and health premiums, which reduce taxable income.</li>
              </ul>
            </>
          ),
        },
        {
          heading: "How pay frequency changes your paycheck",
          body: (
            <>
              <p>
                Annual pay does not change with frequency, but the size and rhythm of each cheque
                does. Bi-weekly pay produces 26 cheques a year, meaning two months each year contain
                three paydays — a useful cushion for annual bills. Semi-monthly pay produces 24 larger
                but slightly irregular cheques tied to calendar dates.
              </p>
              <p>
                At $25/hour and 40 hours, gross pay is $1,000 weekly, $2,000 bi-weekly, roughly
                $2,166 semi-monthly and $4,333 monthly — all the same $52,000 a year.
              </p>
            </>
          ),
        },
        {
          heading: "Ways to increase your take-home pay",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                <strong className="text-foreground">Fix your W-4.</strong> A large refund means you
                lent the government money interest-free all year. Adjusting your W-4 moves that money
                into each paycheck instead.
              </li>
              <li>
                <strong className="text-foreground">Use pre-tax accounts.</strong> HSA and FSA
                contributions avoid both income tax and FICA, so a dollar contributed costs less than
                a dollar of take-home pay.
              </li>
              <li>
                <strong className="text-foreground">Capture the 401(k) match.</strong> An employer
                match is an immediate return that no tax adjustment can beat.
              </li>
              <li>
                <strong className="text-foreground">Check your state.</strong> Alaska, Florida,
                Nevada, New Hampshire, South Dakota, Tennessee, Texas, Washington and Wyoming levy no
                state income tax on wages.
              </li>
            </ul>
          ),
        },
        {
          heading: "Accuracy and limitations",
          body: (
            <p>
              This calculator uses 2026 federal brackets, the standard deduction for your filing
              status and standard FICA rates. Real payroll systems also apply W-4 dependent credits,
              extra withholding requests, local city taxes, garnishments and employer-specific
              benefit deductions. Treat the output as a close estimate and compare it against your
              most recent pay stub.
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "How much is taken out of my paycheck for taxes?",
          answer:
            "Most hourly employees see 20–33% of gross pay withheld. That is 7.65% for FICA (Social Security plus Medicare), federal income tax at your marginal bracket, and state income tax where applicable.",
        },
        {
          question: "How do I calculate my paycheck after taxes?",
          answer:
            "Start with gross pay, subtract pre-tax deductions like 401(k) and health premiums, apply federal income tax on the remainder, then subtract 6.2% Social Security and 1.45% Medicare on gross wages, plus any state tax. The result is your net pay.",
        },
        {
          question: "What is the difference between bi-weekly and semi-monthly pay?",
          answer:
            "Bi-weekly means every two weeks — 26 cheques a year with two three-paycheck months. Semi-monthly means twice a month — 24 slightly larger cheques on fixed dates. Annual pay is identical.",
        },
        {
          question: "Does a 401(k) contribution reduce my taxes?",
          answer:
            "Traditional 401(k) contributions reduce your federal taxable income, so you pay less income tax today. They do not reduce Social Security or Medicare tax, which apply to gross wages.",
        },
        {
          question: "Which states have no income tax?",
          answer:
            "Alaska, Florida, Nevada, New Hampshire, South Dakota, Tennessee, Texas, Washington and Wyoming do not tax wage income, so you can leave the state tax field at 0%.",
        },
        {
          question: "Why is my actual paycheck different from this estimate?",
          answer:
            "Employers apply your specific W-4 settings, dependent credits, local taxes, insurance premiums and any garnishments. This tool models the standard case, so small differences are expected.",
        },
        {
          question: "Is my data stored when I use this calculator?",
          answer:
            "No. All calculations run in your browser. Nothing you type is transmitted or saved.",
        },
      ]}
      relatedTools={relatedPayrollTools(PATH)}
    >
      <CalculatorShell
        title="Estimate your take-home paycheck"
        description="2026 federal brackets, FICA and optional state tax."
        inputs={
          <>
            <div className="space-y-2">
              <Label htmlFor="rate">Hourly rate ($)</Label>
              <Input id="rate" type="number" min="0" step="0.25" value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="hours">Hours / week</Label>
                <Input id="hours" type="number" min="0" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ot">OT hours / week</Label>
                <Input id="ot" type="number" min="0" step="0.5" value={otHours} onChange={(e) => setOtHours(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="frequency">Pay frequency</Label>
              <Select value={frequency} onValueChange={(v) => setFrequency(v as PayFrequency)}>
                <SelectTrigger id="frequency"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAY_FREQUENCIES.map((f) => (
                    <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Filing status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as FilingStatus)}>
                <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Single</SelectItem>
                  <SelectItem value="married">Married filing jointly</SelectItem>
                  <SelectItem value="head">Head of household</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="state">State tax (%)</Label>
                <Input id="state" type="number" min="0" step="0.1" value={stateRate} onChange={(e) => setStateRate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="retirement">401(k) (%)</Label>
                <Input id="retirement" type="number" min="0" max="100" step="1" value={retirement} onChange={(e) => setRetirement(e.target.value)} />
              </div>
            </div>
          </>
        }
        results={
          <>
            <ResultRow label="Gross per paycheck" value={usd(result.grossPerPeriod)} />
            <ResultRow label="Federal income tax" value={`− ${usd(result.federal)}`} />
            <ResultRow label="Social Security" value={`− ${usd(result.socialSecurity)}`} />
            <ResultRow label="Medicare" value={`− ${usd(result.medicare)}`} />
            {result.stateTax > 0 && <ResultRow label="State tax" value={`− ${usd(result.stateTax)}`} />}
            {result.retirement > 0 && <ResultRow label="401(k)" value={`− ${usd(result.retirement)}`} />}
            <ResultRow label="Effective tax rate" value={pct(result.effectiveRate)} />
            <ResultRow
              emphasis
              label="Net pay per paycheck"
              value={usd(result.netPerPeriod)}
              hint={`About ${usd(result.annualNet)} take-home per year on ${usd(result.annualGross)} gross.`}
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
