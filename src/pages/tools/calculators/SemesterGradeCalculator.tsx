import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import { clamp, num, pctText, percentToLetter, percentToPoints } from "@/lib/grades";
import { relatedStudentTools } from "./student-tools";

const PATH = "/calculators/student/semester-grade-calculator";

export default function SemesterGradeCalculator() {
  const [q1, setQ1] = useState("88");
  const [q2, setQ2] = useState("84");
  const [exam, setExam] = useState("80");
  const [quarterWeight, setQuarterWeight] = useState("40");
  const [examWeight, setExamWeight] = useState("20");

  const result = useMemo(() => {
    const g1 = clamp(num(q1), 0, 150);
    const g2 = clamp(num(q2), 0, 150);
    const ge = clamp(num(exam), 0, 150);
    const qw = clamp(num(quarterWeight, 40), 0, 100) / 100;
    const ew = clamp(num(examWeight, 20), 0, 100) / 100;

    const total = qw * 2 + ew;
    const semester = total > 0 ? (g1 * qw + g2 * qw + ge * ew) / total : 0;
    const withoutExam = (g1 + g2) / 2;

    return {
      semester,
      withoutExam,
      letter: percentToLetter(semester),
      points: percentToPoints(semester),
      totalWeight: total * 100,
      examImpact: semester - withoutExam,
    };
  }, [q1, q2, exam, quarterWeight, examWeight]);

  return (
    <CalculatorPage
      metaTitle="Semester Grade Calculator – Quarters + Final Exam"
      metaDescription="Free semester grade calculator. Combine your two quarter grades and final exam score using your school's weighting to get your overall semester grade and letter grade."
      path={PATH}
      h1="Semester Grade Calculator"
      intro="Most schools build a semester grade from two quarter grades plus a semester exam — commonly 40% / 40% / 20%. Enter your grades and your school's weights below to see the semester grade that will land on your transcript."
      applicationCategory="EducationalApplication"
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Student", url: "/calculators/student" },
        { label: "Semester Grade Calculator" },
      ]}
      howTo={{
        name: "How to Calculate a Semester Grade",
        description:
          "Combine quarter grades and a semester exam into an overall semester grade using school weightings.",
        steps: [
          {
            name: "Enter both quarter grades",
            text: "Use the percentage each quarter finished on, not the letter grade.",
          },
          {
            name: "Enter your semester exam score",
            text: "If your school has no semester exam, set the exam weight to 0.",
          },
          {
            name: "Set the weights",
            text: "The default 40/40/20 split is the most common. Your syllabus or student handbook confirms yours.",
          },
          {
            name: "Read your semester grade",
            text: "You get the overall percentage, the letter grade and the 4.0-scale grade points it earns.",
          },
        ],
      }}
      sections={[
        {
          heading: "The 40/40/20 rule",
          body: (
            <>
              <p>
                The standard American semester grade formula weights each quarter at 40% and the
                semester exam at 20%:
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                Semester = (Q1 × 0.40) + (Q2 × 0.40) + (Exam × 0.20)
              </p>
              <p>
                <strong className="text-foreground">Worked example.</strong> Quarters of 88% and 84%
                with an 80% exam gives 35.2 + 33.6 + 16.0 ={" "}
                <strong className="text-foreground">84.8%</strong> — a B. Note the exam pulled the
                grade down by 1.2 points versus the quarter average alone. Some districts use
                45/45/10, and a few use 50/50 with no exam at all, so always confirm before relying
                on any default.
              </p>
            </>
          ),
        },
        {
          heading: "How much can the exam actually move your grade?",
          body: (
            <>
              <p>
                With a 20% exam, the maximum swing between a zero and a perfect paper is 20
                percentage points — but relative to your quarter average, the realistic movement is
                far smaller. If your quarters average 86% and you score 76% on the exam, the semester
                grade drops only to 84%: a 10-point exam gap becomes a 2-point semester change.
              </p>
              <p>
                That cuts both ways. A strong exam rarely rescues two weak quarters. If you need a
                specific outcome, work backwards with the{" "}
                <a href="/calculators/student/final-grade-calculator" className="text-primary hover:underline">
                  final grade calculator
                </a>{" "}
                — it tells you the exact exam score required for a target semester grade.
              </p>
            </>
          ),
        },
        {
          heading: "Semester grade vs report card grade",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                <strong className="text-foreground">Quarter grades</strong> are progress reports.
                They usually do not appear on the official transcript.
              </li>
              <li>
                <strong className="text-foreground">Semester grades</strong> are what get recorded,
                what earn credit, and what feed your GPA.
              </li>
              <li>
                <strong className="text-foreground">Rounding matters.</strong> Many schools round to
                the nearest whole percent, which can turn an 89.5 into an A.
              </li>
              <li>
                <strong className="text-foreground">Exam exemptions exist.</strong> Some schools
                exempt students with high quarter grades — set the exam weight to 0 to model that.
              </li>
            </ul>
          ),
        },
        {
          heading: "Turning semester grades into GPA",
          body: (
            <p>
              Once both semesters are in, those grades become the grade points behind your GPA. Feed
              them into the{" "}
              <a href="/calculators/student/high-school-gpa-calculator" className="text-primary hover:underline">
                high school GPA calculator
              </a>{" "}
              to see the weighted and unweighted result with honors and AP bonuses applied, or the{" "}
              <a href="/calculators/student/gpa-calculator" className="text-primary hover:underline">
                college GPA calculator
              </a>{" "}
              if your courses are measured in credit hours. If your quarter grade itself comes from
              weighted syllabus categories, verify it first with the{" "}
              <a href="/calculators/student/weighted-grade-calculator" className="text-primary hover:underline">
                weighted grade calculator
              </a>
              .
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do you calculate a semester grade?",
          answer:
            "Multiply each quarter grade by its weight (usually 40% each) and the semester exam by its weight (usually 20%), then add the three results together. With quarters of 88% and 84% and an exam of 80%, the semester grade is 84.8%.",
        },
        {
          question: "What is the standard semester grade weighting?",
          answer:
            "40% for each quarter and 20% for the semester exam is the most common split in US schools. Some districts use 45/45/10, and schools without a semester exam simply average the two quarters.",
        },
        {
          question: "Does the semester exam replace my quarter grades?",
          answer:
            "No. It is blended with them. Both quarters together normally count for 80% of the semester grade, so the exam adjusts your standing rather than resetting it.",
        },
        {
          question: "What if my school does not give a semester exam?",
          answer:
            "Set the exam weight to 0. The calculator then averages your two quarter grades, which is exactly what those schools do.",
        },
        {
          question: "Does the semester grade go on my transcript?",
          answer:
            "Yes. At most schools the semester grade — not the individual quarter grades — is the one recorded on the transcript and used to calculate GPA and course credit.",
        },
        {
          question: "Is this semester grade calculator free?",
          answer:
            "Yes. It is completely free, requires no sign-up, and everything is calculated in your browser so no grades are uploaded or stored.",
        },
      ]}
      relatedTools={relatedStudentTools(PATH)}
    >
      <CalculatorShell
        title="Combine your quarters and exam"
        description="Defaults follow the standard 40 / 40 / 20 split."
        inputs={
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="q1">Quarter 1 grade (%)</Label>
                <Input id="q1" type="number" min="0" max="150" step="0.1" value={q1} onChange={(e) => setQ1(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="q2">Quarter 2 grade (%)</Label>
                <Input id="q2" type="number" min="0" max="150" step="0.1" value={q2} onChange={(e) => setQ2(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="exam">Semester exam score (%)</Label>
              <Input id="exam" type="number" min="0" max="150" step="0.1" value={exam} onChange={(e) => setExam(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-border">
              <div className="space-y-2">
                <Label htmlFor="qw">Weight per quarter (%)</Label>
                <Input id="qw" type="number" min="0" max="50" step="1" value={quarterWeight} onChange={(e) => setQuarterWeight(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ew">Exam weight (%)</Label>
                <Input id="ew" type="number" min="0" max="100" step="1" value={examWeight} onChange={(e) => setExamWeight(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Weights currently total {result.totalWeight.toFixed(0)}%. Set the exam weight to 0 if
              your school has no semester exam.
            </p>
          </>
        }
        results={
          <>
            <ResultRow label="Quarter average" value={pctText(result.withoutExam)} />
            <ResultRow
              label="Exam impact"
              value={`${result.examImpact >= 0 ? "+" : ""}${result.examImpact.toFixed(1)} pts`}
            />
            <ResultRow label="Letter grade" value={result.letter} />
            <ResultRow label="Grade points (4.0)" value={result.points.toFixed(1)} />
            <ResultRow
              emphasis
              label="Semester grade"
              value={pctText(result.semester)}
              hint={`That is a ${result.letter} — worth ${result.points.toFixed(1)} grade points toward your GPA.`}
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
