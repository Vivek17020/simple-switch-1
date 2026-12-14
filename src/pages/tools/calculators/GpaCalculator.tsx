import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import {
  LETTER_OPTIONS,
  calculateGpa,
  num,
  type GpaCourse,
} from "@/lib/grades";
import { relatedStudentTools } from "./student-tools";

const PATH = "/calculators/student/gpa-calculator";

let idCounter = 0;
const newCourse = (grade = "A", credits = "3"): GpaCourse => ({
  id: `c${++idCounter}`,
  name: "",
  grade,
  credits,
});

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2";

export default function GpaCalculator() {
  const [courses, setCourses] = useState<GpaCourse[]>([
    newCourse("A", "3"),
    newCourse("B+", "4"),
    newCourse("A-", "3"),
    newCourse("B", "3"),
  ]);
  const [priorGpa, setPriorGpa] = useState("");
  const [priorCredits, setPriorCredits] = useState("");

  const result = useMemo(() => calculateGpa(courses), [courses]);

  const cumulative = useMemo(() => {
    const pg = num(priorGpa);
    const pc = Math.max(0, num(priorCredits));
    if (pc <= 0 || result.totalCredits <= 0) return null;
    const points = pg * pc + result.totalPoints;
    const credits = pc + result.totalCredits;
    return { gpa: points / credits, credits };
  }, [priorGpa, priorCredits, result]);

  const update = (id: string, patch: Partial<GpaCourse>) =>
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <CalculatorPage
      metaTitle="GPA Calculator – Semester & Cumulative GPA (4.0)"
      metaDescription="Free GPA calculator for college and university students. Enter letter grades and credit hours to get your semester GPA on the 4.0 scale, plus your new cumulative GPA."
      path={PATH}
      h1="GPA Calculator"
      intro="Enter each course, its letter grade and how many credit hours it is worth. The calculator returns your semester GPA on the standard 4.0 scale, and — if you add your existing GPA and credits — the cumulative GPA you will have once this term is posted."
      applicationCategory="EducationalApplication"
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Student", url: "/calculators/student" },
        { label: "GPA Calculator" },
      ]}
      howTo={{
        name: "How to Calculate Your GPA",
        description:
          "Calculate a semester and cumulative grade point average on the 4.0 scale from letter grades and credit hours.",
        steps: [
          {
            name: "List every course this term",
            text: "Add one row per course. Course names are optional and only there to help you keep track.",
          },
          {
            name: "Select the letter grade",
            text: "Choose the grade you earned or expect. Plus and minus grades carry different point values.",
          },
          {
            name: "Enter the credit hours",
            text: "Most courses are 3 or 4 credits. Labs and seminars are often 1 or 2.",
          },
          {
            name: "Add your prior GPA (optional)",
            text: "Enter your current cumulative GPA and the total credits behind it to project your new cumulative GPA.",
          },
          {
            name: "Read your GPA",
            text: "The semester GPA updates instantly as you type. Nothing is uploaded or saved.",
          },
        ],
      }}
      sections={[
        {
          heading: "How GPA is actually calculated",
          body: (
            <>
              <p>
                GPA is a credit-weighted average, not a simple average of your grades. Each letter
                grade converts to grade points on the 4.0 scale, those points are multiplied by the
                course's credit hours to give quality points, and the total quality points are
                divided by total credits attempted.
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                GPA = Σ (grade points × credit hours) ÷ Σ credit hours
              </p>
              <p>
                <strong className="text-foreground">Worked example.</strong> An A (4.0) in a 3-credit
                course and a B (3.0) in a 4-credit course gives 12 + 12 = 24 quality points across 7
                credits — a GPA of 3.43, not the 3.50 a plain average would suggest. The heavier
                course pulls harder, which is why a bad grade in a 4-credit class hurts more than one
                in a 1-credit lab.
              </p>
            </>
          ),
        },
        {
          heading: "The 4.0 grade point scale",
          body: (
            <>
              <p>Most US colleges use this scale, though a few omit plus/minus grades entirely:</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm mt-3">
                {LETTER_OPTIONS.map((letter) => (
                  <div
                    key={letter}
                    className="flex justify-between rounded border border-border px-3 py-2"
                  >
                    <span className="font-semibold text-foreground">{letter}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {require_points(letter)}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-4">
                Check your registrar's page before relying on any calculator: some schools award 4.3
                for an A+, and a handful use a 4.33 or 5.0 ceiling. This tool uses the most common
                convention, where A and A+ are both 4.0.
              </p>
            </>
          ),
        },
        {
          heading: "Semester GPA vs cumulative GPA",
          body: (
            <>
              <p>
                <strong className="text-foreground">Semester GPA</strong> covers only the courses in
                the current term.{" "}
                <strong className="text-foreground">Cumulative GPA</strong> covers every graded
                credit you have attempted. The more credits you have already banked, the less a
                single term can move the cumulative figure — this is why raising a GPA gets harder
                every year.
              </p>
              <p>
                To project the cumulative number, this calculator converts your prior GPA back into
                quality points (prior GPA × prior credits), adds this term's points, and divides by
                the combined credits. That is exactly what your registrar does.
              </p>
            </>
          ),
        },
        {
          heading: "What counts and what does not",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                <strong className="text-foreground">Pass/fail courses</strong> usually earn credit
                but carry no grade points, so leave them out.
              </li>
              <li>
                <strong className="text-foreground">Withdrawals (W)</strong> normally do not affect
                GPA, but an unofficial withdrawal (WF) often counts as an F.
              </li>
              <li>
                <strong className="text-foreground">Transfer credits</strong> typically transfer
                credit hours but not grade points.
              </li>
              <li>
                <strong className="text-foreground">Repeated courses</strong> may replace the
                original grade or be averaged with it, depending on your school's policy.
              </li>
              <li>
                <strong className="text-foreground">Incompletes (I)</strong> are excluded until a
                final grade is filed.
              </li>
            </ul>
          ),
        },
        {
          heading: "Raising your GPA: what actually moves the number",
          body: (
            <>
              <p>
                Because GPA is credit-weighted, the highest-leverage improvements are in your
                heaviest courses. Going from a B to an A in a 4-credit class adds 4 quality points;
                the same jump in a 1-credit class adds one. If you are deciding where to spend
                revision time late in a term, put it into the course with the most credits and the
                most assessment weight still outstanding.
              </p>
              <p>
                To find out exactly what you need on the last assessment of a course, use the{" "}
                <a href="/calculators/student/final-grade-calculator" className="text-primary hover:underline">
                  final grade calculator
                </a>
                . If your syllabus splits the grade into categories, run the numbers through the{" "}
                <a href="/calculators/student/weighted-grade-calculator" className="text-primary hover:underline">
                  weighted grade calculator
                </a>{" "}
                first so you know your true current standing.
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do I calculate my GPA?",
          answer:
            "Convert each letter grade to grade points on the 4.0 scale, multiply each by the course's credit hours to get quality points, add all the quality points together, then divide by the total credit hours attempted.",
        },
        {
          question: "What is a good GPA in college?",
          answer:
            "A 3.0 is generally considered solid, 3.5 and above is strong and usually required for honours or competitive graduate programmes, and most schools place students below 2.0 on academic probation.",
        },
        {
          question: "Does an A+ count as 4.3?",
          answer:
            "At most US colleges an A+ is capped at 4.0, which is what this calculator uses. Some institutions do award 4.3 grade points for an A+, so check your registrar's official scale.",
        },
        {
          question: "How do I calculate my cumulative GPA?",
          answer:
            "Multiply your existing cumulative GPA by the credits it is based on to get your prior quality points, add this term's quality points, then divide by your total credits including this term. Enter your prior GPA and credits above and the calculator does this for you.",
        },
        {
          question: "Do pass/fail courses affect GPA?",
          answer:
            "Normally no. Pass/fail courses award credit hours but no grade points, so they are excluded from the GPA calculation entirely. A failing grade in a pass/fail course can still count at some schools.",
        },
        {
          question: "Is this GPA calculator free?",
          answer:
            "Yes. It is completely free, requires no sign-up, and runs entirely in your browser — none of your grades are uploaded or stored anywhere.",
        },
      ]}
      relatedTools={relatedStudentTools(PATH)}
    >
      <CalculatorShell
        title="Enter your courses"
        description="Grades and credit hours — your GPA updates as you type."
        inputs={
          <>
            <div className="space-y-3">
              {courses.map((course, index) => (
                <div key={course.id} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-5 space-y-1">
                    {index === 0 && <Label className="text-xs">Course</Label>}
                    <Input
                      aria-label={`Course ${index + 1} name`}
                      placeholder={`Course ${index + 1}`}
                      value={course.name}
                      onChange={(e) => update(course.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="col-span-3 space-y-1">
                    {index === 0 && <Label className="text-xs">Grade</Label>}
                    <select
                      aria-label={`Course ${index + 1} grade`}
                      className={selectClass}
                      value={course.grade}
                      onChange={(e) => update(course.id, { grade: e.target.value })}
                    >
                      {LETTER_OPTIONS.map((letter) => (
                        <option key={letter} value={letter}>
                          {letter}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-3 space-y-1">
                    {index === 0 && <Label className="text-xs">Credits</Label>}
                    <Input
                      aria-label={`Course ${index + 1} credit hours`}
                      type="number"
                      min="0"
                      step="0.5"
                      value={course.credits}
                      onChange={(e) => update(course.id, { credits: e.target.value })}
                    />
                  </div>
                  <div className="col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove course ${index + 1}`}
                      disabled={courses.length <= 1}
                      onClick={() => setCourses((prev) => prev.filter((c) => c.id !== course.id))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setCourses((prev) => [...prev, newCourse()])}
            >
              <Plus className="h-4 w-4 mr-2" /> Add course
            </Button>

            <div className="pt-4 border-t border-border grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="priorgpa">Prior cumulative GPA</Label>
                <Input
                  id="priorgpa"
                  type="number"
                  min="0"
                  max="4.3"
                  step="0.01"
                  placeholder="optional"
                  value={priorGpa}
                  onChange={(e) => setPriorGpa(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="priorcredits">Prior credits earned</Label>
                <Input
                  id="priorcredits"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="optional"
                  value={priorCredits}
                  onChange={(e) => setPriorCredits(e.target.value)}
                />
              </div>
            </div>
          </>
        }
        results={
          <>
            <ResultRow label="Courses counted" value={`${result.counted}`} />
            <ResultRow label="Total credit hours" value={result.totalCredits.toFixed(1)} />
            <ResultRow label="Total quality points" value={result.totalPoints.toFixed(2)} />
            {cumulative && (
              <>
                <ResultRow label="New total credits" value={cumulative.credits.toFixed(1)} />
                <ResultRow label="New cumulative GPA" value={cumulative.gpa.toFixed(2)} />
              </>
            )}
            <ResultRow
              emphasis
              label="Semester GPA"
              value={result.gpa.toFixed(2)}
              hint={
                cumulative
                  ? `Your cumulative GPA becomes ${cumulative.gpa.toFixed(2)} across ${cumulative.credits.toFixed(0)} credits.`
                  : "Add your prior GPA and credits to project your cumulative GPA."
              }
            />
          </>
        }
      />
    </CalculatorPage>
  );
}

/** Grade points for the reference table. */
function require_points(letter: string): string {
  const table: Record<string, number> = {
    "A+": 4.0,
    A: 4.0,
    "A-": 3.7,
    "B+": 3.3,
    B: 3.0,
    "B-": 2.7,
    "C+": 2.3,
    C: 2.0,
    "C-": 1.7,
    "D+": 1.3,
    D: 1.0,
    "D-": 0.7,
    F: 0.0,
  };
  return (table[letter] ?? 0).toFixed(1);
}
