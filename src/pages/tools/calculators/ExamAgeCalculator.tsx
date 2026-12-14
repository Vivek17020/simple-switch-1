import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import { EXAMS, checkEligibility, type Category } from "@/lib/exam-eligibility";
import { relatedStudentTools } from "./student-tools";

const PATH = "/calculators/exam-age-eligibility-calculator";
const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const sel = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

export default function ExamAgeCalculator() {
  const [dob, setDob] = useState("2000-06-15");
  const [year, setYear] = useState(String(new Date().getFullYear() + 1));
  const [category, setCategory] = useState<Category>("GEN");
  const [pwbd, setPwbd] = useState(false);
  const [used, setUsed] = useState("0");

  const results = useMemo(() => {
    const d = new Date(dob + "T00:00:00");
    if (isNaN(d.getTime())) return [];
    const y = Number(year) || new Date().getFullYear();
    return EXAMS.map((e) => checkEligibility(e, d, y, category, pwbd, Number(used) || 0));
  }, [dob, year, category, pwbd, used]);

  const upsc = results[0];

  return (
    <CalculatorPage
      metaTitle="Govt Exam Age Calculator 2027 – UPSC, SSC, RRB, Bank Eligibility"
      metaDescription="Free age calculator for government exams. Enter your date of birth and category to check age eligibility, relaxation and attempts left for UPSC, SSC CGL, CHSL, GD, RRB NTPC, IBPS PO and SBI PO."
      path={PATH}
      h1="Government Exam Age & Attempt Calculator"
      intro="Enter your date of birth, category and exam year. You instantly see your exact age on each exam's official cutoff date, your upper age limit after relaxation, whether you are eligible, and how many UPSC attempts you have left."
      applicationCategory="EducationalApplication"
      breadcrumbs={[{ label: "Calculators", url: "/calculators" }, { label: "Exam Age Calculator" }]}
      howTo={{
        name: "How to check age eligibility for a government exam",
        description: "Find your age on the exam cutoff date and compare it with the category-wise age limit.",
        steps: [
          { name: "Enter date of birth", text: "Use the date on your Class 10 certificate — exams only accept that record." },
          { name: "Pick the exam year", text: "Age is counted on a fixed cutoff date in that year, such as 1 August for UPSC." },
          { name: "Choose category and PwBD", text: "OBC gets 3 extra years, SC/ST 5, PwBD 10 more on top." },
          { name: "Read the table", text: "Each exam shows your age on its cutoff date, your limit and whether you qualify." },
        ],
      }}
      sections={[
        {
          heading: "Age limits and relaxation used",
          body: (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border border-border">
                <thead className="bg-muted"><tr><th className="p-2 text-left">Exam</th><th className="p-2">Age (General)</th><th className="p-2">Cutoff date</th></tr></thead>
                <tbody>
                  {EXAMS.map((e) => (
                    <tr key={e.id} className="border-t border-border">
                      <td className="p-2">{e.name}</td>
                      <td className="p-2 text-center">{e.minAge}–{e.maxAge}</td>
                      <td className="p-2 text-center">{new Date(2000, e.cutoff[0] - 1, e.cutoff[1]).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3">Relaxation: OBC (non-creamy layer) +3 years, SC/ST +5 years, PwBD +10 years over the category limit. UPSC attempts: General/EWS 6, OBC 9, SC/ST unlimited; PwBD General/EWS/OBC 9.</p>
            </div>
          ),
        },
        {
          heading: "Important",
          body: <p>Limits change by post and by notification year. Always confirm with the official notification before you apply. Ex-servicemen, J&amp;K domicile and departmental relaxations are not included.</p>,
        },
      ]}
      faqs={[
        { question: "What is the age limit for UPSC 2027?", answer: "21 to 32 years for General and EWS on 1 August 2027. OBC can be up to 35, SC/ST up to 37, and PwBD gets 10 more years." },
        { question: "How many attempts are allowed in UPSC?", answer: "General and EWS get 6 attempts, OBC 9, and SC/ST unlimited attempts until the upper age limit." },
        { question: "Is age counted on the exam date?", answer: "No. Each exam fixes a cutoff date in its notification, for example 1 August for UPSC and SSC CGL, and 1 January for RRB NTPC." },
        { question: "Is this calculator free?", answer: "Yes. It runs in your browser and nothing you enter is stored." },
      ]}
      relatedTools={relatedStudentTools(PATH)}
    >
      <CalculatorShell
        title="Check your eligibility"
        description="Results update as you type."
        inputs={
          <>
            <div className="space-y-2"><Label htmlFor="dob">Date of birth</Label><Input id="dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="yr">Exam year</Label><Input id="yr" type="number" min={2024} max={2040} value={year} onChange={(e) => setYear(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="cat">Category</Label>
              <select id="cat" className={sel} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                <option value="GEN">General</option><option value="EWS">EWS</option><option value="OBC">OBC (NCL)</option><option value="SC">SC</option><option value="ST">ST</option>
              </select></div>
            <div className="flex items-center gap-2"><Checkbox id="pwbd" checked={pwbd} onCheckedChange={(v) => setPwbd(v === true)} /><Label htmlFor="pwbd">Person with Benchmark Disability (PwBD)</Label></div>
            <div className="space-y-2"><Label htmlFor="used">UPSC attempts already used</Label><Input id="used" type="number" min={0} value={used} onChange={(e) => setUsed(e.target.value)} /></div>
          </>
        }
        results={upsc ? (
          <>
            <ResultRow label="Age on UPSC cutoff" value={`${upsc.age.years}y ${upsc.age.months}m ${upsc.age.days}d`} hint={fmt(upsc.cutoffDate)} />
            <ResultRow label="UPSC attempts left" value={upsc.attemptsLeft === null ? "Unlimited" : String(upsc.attemptsLeft)} />
            <ResultRow label="UPSC last year by age" value={String(upsc.lastYear)} />
            <div className="space-y-2 pt-2">
              {results.map((r) => (
                <div key={r.exam.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>{r.exam.name}</span>
                  <Badge variant={r.eligible ? "default" : "destructive"} title={r.reason}>{r.eligible ? `Eligible · max ${r.upperAge}` : "Not eligible"}</Badge>
                </div>
              ))}
            </div>
          </>
        ) : <p>Enter a valid date of birth.</p>}
      />
    </CalculatorPage>
  );
}
