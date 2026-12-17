import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import { clamp, num, pctText, percentToLetter, requiredFinalScore } from "@/lib/grades";
import { relatedStudentTools } from "./student-tools";

const PATH = "/calculators/student/final-grade-calculator";

export default function FinalGradeCalculator() {
  const [currentGrade, setCurrentGrade] = useState("84");
  const [targetGrade, setTargetGrade] = useState("90");
  const [finalWeight, setFinalWeight] = useState("20");

  const result = useMemo(() => {
    const current = clamp(num(currentGrade), 0, 150);
    const target = clamp(num(targetGrade), 0, 150);
    const weight = clamp(num(finalWeight, 20), 0.5, 100) / 100;

    const required = requiredFinalScore(current, target, weight);
    const maxPossible = current * (1 - weight) + 100 * weight;
    const minPossible = current * (1 - weight);

    let verdict: string;
    if (required <= 0) verdict = "You have already secured this grade — even a zero keeps you there.";
    else if (required <= 70) verdict = "Comfortable. A steady performance gets you there.";
    else if (required <= 90) verdict = "Achievable, but you will need a strong final.";
    else if (required <= 100) verdict = "Tight. You need close to a perfect paper.";
    else verdict = "Not reachable with this final alone — see if extra credit is offered.";

    return { current, target, weight, required, maxPossible, minPossible, verdict };
  }, [currentGrade, targetGrade, finalWeight]);

  return (
    <CalculatorPage
      metaTitle="Final Grade Calculator – What Do I Need on My Final?"
      metaDescription="Free final grade calculator. Enter your current grade, your target grade and how much the final exam is worth to find the exact score you need to pass or hit your goal."
      path={PATH}
      h1="Final Grade Calculator"
      intro="Work out the exact score you need on your final exam. Enter the grade you currently hold in the course, the overall grade you want to finish with, and the percentage of the course grade the final is worth — the answer updates instantly."
      applicationCategory="EducationalApplication"
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Student", url: "/calculators/student" },
        { label: "Final Grade Calculator" },
      ]}
      howTo={{
        name: "How to Calculate What You Need on a Final Exam",
        description:
          "Find the score required on a final exam to reach a target overall course grade.",
        steps: [
          {
            name: "Find your current grade",
            text: "Take the overall percentage your instructor or gradebook currently shows for the course.",
          },
          {
            name: "Set your target grade",
            text: "Enter the overall course percentage you want to finish with — 90 for an A-, 60 to pass, and so on.",
          },
          {
            name: "Enter the final exam weight",
            text: "Your syllabus states this, usually between 15% and 40% of the course grade.",
          },
          {
            name: "Read the required score",
            text: "The calculator returns the exam percentage you need, along with your best and worst possible finishing grades.",
          },
        ],
      }}
      sections={[
        {
          heading: "The formula",
          body: (
            <>
              <p>
                Your final course grade is a weighted blend of everything before the exam and the
                exam itself. Rearranging that relationship to solve for the exam score gives:
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                Required = (target − current × (1 − weight)) ÷ weight
              </p>
              <p>
                <strong className="text-foreground">Worked example.</strong> You hold 84% and want
                90% overall, with the final worth 20%. Your existing work contributes 84 × 0.80 =
                67.2 points. You need 90 − 67.2 = 22.8 points from an exam worth 20 points of the
                total, so you need 22.8 ÷ 0.20 = <strong className="text-foreground">114%</strong> —
                not reachable. Drop the target to 87% and the requirement falls to 99%; target 85%
                and it is 89%.
              </p>
              <p>
                This is why checking early matters. The heavier the exam, the more one paper can
                rescue — or sink — a course.
              </p>
            </>
          ),
        },
        {
          heading: "What score do I need to pass?",
          body: (
            <>
              <p>
                Set the target to your institution's pass mark — commonly 60% for a D or 70% for a C
                where a C is required for the major. Then read the required score. If the number is
                at or below zero, you have already passed the course regardless of the exam.
              </p>
              <p>
                The calculator also shows your <strong className="text-foreground">best case</strong>{" "}
                (a perfect exam) and{" "}
                <strong className="text-foreground">worst case</strong> (a zero). If your best case
                is below the pass mark, no exam performance can save the course and you should speak
                to your instructor about incompletes, retakes or withdrawal deadlines immediately.
              </p>
            </>
          ),
        },
        {
          heading: "Getting your current grade right",
          body: (
            <>
              <p>
                The output is only as good as the current grade you type in. Two common mistakes
                distort it badly:
              </p>
              <ul className="list-disc list-inside space-y-2 mt-2">
                <li>
                  <strong className="text-foreground">Using a raw points total</strong> when the
                  syllabus uses category weights. Homework at 20% and exams at 50% cannot be added
                  up as plain points — run them through the{" "}
                  <a href="/calculators/student/weighted-grade-calculator" className="text-primary hover:underline">
                    weighted grade calculator
                  </a>{" "}
                  first.
                </li>
                <li>
                  <strong className="text-foreground">Counting ungraded work</strong>. If two
                  assignments are still outstanding, your displayed grade is based on a smaller
                  denominator than the final one will be.
                </li>
              </ul>
            </>
          ),
        },
        {
          heading: "If the number comes back above 100%",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                <strong className="text-foreground">Check for extra credit.</strong> Even a few
                points shifts the requirement several percent when the exam is lightly weighted.
              </li>
              <li>
                <strong className="text-foreground">Check for dropped scores.</strong> Many syllabi
                drop the lowest quiz or homework, which quietly raises your current grade.
              </li>
              <li>
                <strong className="text-foreground">Look at rounding policy.</strong> An 89.5 that
                rounds to an A changes the arithmetic.
              </li>
              <li>
                <strong className="text-foreground">Recalculate for the next grade down.</strong> A
                B+ you can actually reach is worth more than an A you cannot.
              </li>
            </ul>
          ),
        },
        {
          heading: "How this feeds into your GPA",
          body: (
            <p>
              A course grade only matters through its effect on your GPA, and that effect scales with
              credit hours. Once you know your likely finishing grade, drop it into the{" "}
              <a href="/calculators/student/gpa-calculator" className="text-primary hover:underline">
                GPA calculator
              </a>{" "}
              to see the real impact on your term and cumulative average. High school students should
              use the{" "}
              <a href="/calculators/student/high-school-gpa-calculator" className="text-primary hover:underline">
                high school GPA calculator
              </a>
              , which handles honors and AP weighting.
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do I calculate what I need on my final exam?",
          answer:
            "Use the formula (target grade − current grade × (1 − final weight)) ÷ final weight. For example, holding 84% with a 20% final and targeting 90% overall, you need (90 − 84 × 0.8) ÷ 0.2 = 114%.",
        },
        {
          question: "What if the calculator says I need more than 100%?",
          answer:
            "Your target is out of reach with the final alone. Check for extra credit, dropped lowest scores or rounding policies, then recalculate against the next grade band down.",
        },
        {
          question: "What grade do I need to pass my class?",
          answer:
            "Set the target to your pass mark — usually 60% for a D or 70% where a C is required. If the required score comes out at zero or below, you have already passed no matter how the exam goes.",
        },
        {
          question: "How much is a final exam usually worth?",
          answer:
            "Most courses weight the final between 15% and 40% of the overall grade. Your syllabus is the authoritative source; never assume.",
        },
        {
          question: "Can a final exam really change my grade a lot?",
          answer:
            "It depends entirely on its weight. A 40% final can move your course grade by many letter grades; a 10% final can shift it by at most a few percentage points in either direction.",
        },
        {
          question: "Is this final grade calculator free?",
          answer:
            "Yes. It is free, needs no sign-up, and runs entirely in your browser — nothing you enter is uploaded or stored.",
        },
      ]}
      relatedTools={relatedStudentTools(PATH)}
    >
      <CalculatorShell
        title="What do I need on the final?"
        description="Three numbers from your syllabus and gradebook."
        inputs={
          <>
            <div className="space-y-2">
              <Label htmlFor="current">Current grade (%)</Label>
              <Input
                id="current"
                type="number"
                min="0"
                max="150"
                step="0.1"
                value={currentGrade}
                onChange={(e) => setCurrentGrade(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                The overall course percentage before the final.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="target">Target overall grade (%)</Label>
              <Input
                id="target"
                type="number"
                min="0"
                max="150"
                step="0.1"
                value={targetGrade}
                onChange={(e) => setTargetGrade(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="weight">Final exam weight (%)</Label>
              <Input
                id="weight"
                type="number"
                min="1"
                max="100"
                step="1"
                value={finalWeight}
                onChange={(e) => setFinalWeight(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Found on your syllabus — typically 15% to 40%.
              </p>
            </div>
          </>
        }
        results={
          <>
            <ResultRow label="Locked in before the final" value={pctText(result.minPossible)} />
            <ResultRow label="Best possible grade" value={pctText(result.maxPossible)} />
            <ResultRow
              label="Best possible letter"
              value={percentToLetter(result.maxPossible)}
            />
            <ResultRow
              label="If you score 70%"
              value={pctText(result.current * (1 - result.weight) + 70 * result.weight)}
            />
            <ResultRow
              label="If you score 90%"
              value={pctText(result.current * (1 - result.weight) + 90 * result.weight)}
            />
            <ResultRow
              emphasis
              label="You need on the final"
              value={pctText(Math.max(0, result.required))}
              hint={result.verdict}
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
