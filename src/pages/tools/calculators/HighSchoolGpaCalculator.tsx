import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import {
  COURSE_WEIGHTS,
  LETTER_OPTIONS,
  calculateGpa,
  type CourseType,
  type GpaCourse,
} from "@/lib/grades";
import { relatedStudentTools } from "./student-tools";

const PATH = "/calculators/student/high-school-gpa-calculator";

let idCounter = 0;
const newCourse = (grade = "A", type: CourseType = "regular"): GpaCourse => ({
  id: `h${++idCounter}`,
  name: "",
  grade,
  credits: "1",
  type,
});

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2";

export default function HighSchoolGpaCalculator() {
  const [courses, setCourses] = useState<GpaCourse[]>([
    newCourse("A", "ap"),
    newCourse("B+", "honors"),
    newCourse("A-", "regular"),
    newCourse("B", "regular"),
    newCourse("A", "regular"),
  ]);

  const unweighted = useMemo(() => calculateGpa(courses, false), [courses]);
  const weighted = useMemo(() => calculateGpa(courses, true), [courses]);

  const update = (id: string, patch: Partial<GpaCourse>) =>
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <CalculatorPage
      metaTitle="High School GPA Calculator – Weighted & Unweighted"
      metaDescription="Free high school GPA calculator. Get your unweighted 4.0 GPA and your weighted GPA with honors and AP quality points, using the same method high schools use."
      path={PATH}
      h1="High School GPA Calculator"
      intro="High schools report two numbers: an unweighted GPA capped at 4.0, and a weighted GPA that adds quality points for honors and AP or IB classes. This calculator gives you both at once, so you know exactly which figure a college is looking at."
      applicationCategory="EducationalApplication"
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Student", url: "/calculators/student" },
        { label: "High School GPA Calculator" },
      ]}
      howTo={{
        name: "How to Calculate High School GPA",
        description:
          "Calculate weighted and unweighted high school GPA from letter grades, course credits and course difficulty level.",
        steps: [
          {
            name: "Add each class",
            text: "One row per class on your transcript for the term or year you are calculating.",
          },
          {
            name: "Pick the letter grade",
            text: "Use the grade on your report card, including plus and minus if your school records them.",
          },
          {
            name: "Set the course level",
            text: "Regular adds nothing, Honors adds 0.5 quality points and AP or IB adds a full 1.0 point.",
          },
          {
            name: "Enter the credit value",
            text: "Most year-long high school classes are 1 credit; semester classes are usually 0.5.",
          },
          {
            name: "Compare both GPAs",
            text: "The unweighted GPA is capped at 4.0; the weighted GPA can exceed it. Colleges often recalculate their own version.",
          },
        ],
      }}
      sections={[
        {
          heading: "Weighted vs unweighted GPA",
          body: (
            <>
              <p>
                <strong className="text-foreground">Unweighted GPA</strong> treats every class the
                same. An A is 4.0 whether it was AP Physics or a study elective, and the maximum is
                4.0.
              </p>
              <p>
                <strong className="text-foreground">Weighted GPA</strong> rewards course difficulty
                by adding quality points — typically +0.5 for honors and +1.0 for AP or IB — so a
                student loading up on advanced classes can finish above 4.0. Scales vary: some
                districts cap weighted GPA at 5.0, others at 4.5, and a few weight dual-enrollment
                classes too.
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                Weighted GPA = Σ ((grade points + course bonus) × credits) ÷ Σ credits
              </p>
            </>
          ),
        },
        {
          heading: "Which GPA do colleges actually use?",
          body: (
            <>
              <p>
                Most selective colleges <em>recalculate</em> GPA themselves. They commonly strip out
                non-academic classes such as PE and study hall, convert everything back to an
                unweighted 4.0 scale, and then apply their own weighting for rigor. That means your
                school's weighted number is a signal, not a verdict.
              </p>
              <p>
                What consistently matters more is the combination of GPA and course rigor: a 3.8
                unweighted with four APs reads far stronger than a 4.0 unweighted with none.
                Admissions officers see the transcript, not just the average.
              </p>
            </>
          ),
        },
        {
          heading: "What is a good high school GPA?",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                <strong className="text-foreground">3.0 unweighted</strong> — solid; opens most state
                universities.
              </li>
              <li>
                <strong className="text-foreground">3.5 unweighted</strong> — competitive at strong
                public universities and many privates.
              </li>
              <li>
                <strong className="text-foreground">3.8 and above</strong> — the range where highly
                selective admissions becomes realistic, assuming rigorous coursework.
              </li>
              <li>
                <strong className="text-foreground">Below 2.0</strong> — usually triggers academic
                intervention and can put graduation requirements at risk.
              </li>
            </ul>
          ),
        },
        {
          heading: "Raising a high school GPA before you graduate",
          body: (
            <>
              <p>
                Freshman and sophomore grades are already heavily diluted by the time you apply, so
                the practical levers are the classes you are sitting in right now. Work out exactly
                what each remaining assessment is worth with the{" "}
                <a href="/calculators/student/final-grade-calculator" className="text-primary hover:underline">
                  final grade calculator
                </a>
                , and confirm your current standing in each class with the{" "}
                <a href="/calculators/student/weighted-grade-calculator" className="text-primary hover:underline">
                  weighted grade calculator
                </a>
                .
              </p>
              <p>
                If your school reports separate quarter and exam grades, the{" "}
                <a href="/calculators/student/semester-grade-calculator" className="text-primary hover:underline">
                  semester grade calculator
                </a>{" "}
                shows how those combine before anything reaches your transcript. Heading to college?
                The{" "}
                <a href="/calculators/student/gpa-calculator" className="text-primary hover:underline">
                  college GPA calculator
                </a>{" "}
                uses credit hours instead of course credits.
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do you calculate weighted high school GPA?",
          answer:
            "Convert each letter grade to points on the 4.0 scale, add the bonus for course level (typically +0.5 for honors and +1.0 for AP or IB), multiply by the course credit, total everything and divide by total credits.",
        },
        {
          question: "What is the difference between weighted and unweighted GPA?",
          answer:
            "Unweighted GPA caps every A at 4.0 regardless of difficulty. Weighted GPA adds extra quality points for honors, AP and IB classes, so it can rise above 4.0 and reflects how demanding your schedule was.",
        },
        {
          question: "Can your GPA be higher than 4.0?",
          answer:
            "Only on a weighted scale. With AP and honors bonuses a weighted GPA commonly reaches 4.5 or even 5.0 depending on your district's policy. Unweighted GPA is always capped at 4.0.",
        },
        {
          question: "Do colleges look at weighted or unweighted GPA?",
          answer:
            "Most selective colleges recalculate GPA using their own method — usually unweighted academic courses only — and then consider course rigor separately. Both numbers matter, but the transcript itself matters most.",
        },
        {
          question: "How many credits is a high school class worth?",
          answer:
            "A full-year class is typically 1 credit and a semester class 0.5 credits, though some schools use 5 and 2.5 instead. Use whichever unit your transcript uses — the ratio is what matters.",
        },
        {
          question: "Is this high school GPA calculator free?",
          answer:
            "Yes. It is free, requires no account, and runs entirely in your browser, so your grades are never uploaded or stored.",
        },
      ]}
      relatedTools={relatedStudentTools(PATH)}
    >
      <CalculatorShell
        title="Enter your classes"
        description="Weighted and unweighted GPA calculated side by side."
        inputs={
          <>
            <div className="space-y-3">
              {courses.map((course, index) => (
                <div key={course.id} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-4 space-y-1">
                    {index === 0 && <Label className="text-xs">Class</Label>}
                    <Input
                      aria-label={`Class ${index + 1} name`}
                      placeholder={`Class ${index + 1}`}
                      value={course.name}
                      onChange={(e) => update(course.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="col-span-3 space-y-1">
                    {index === 0 && <Label className="text-xs">Level</Label>}
                    <select
                      aria-label={`Class ${index + 1} level`}
                      className={selectClass}
                      value={course.type ?? "regular"}
                      onChange={(e) =>
                        update(course.id, { type: e.target.value as CourseType })
                      }
                    >
                      {(Object.keys(COURSE_WEIGHTS) as CourseType[]).map((key) => (
                        <option key={key} value={key}>
                          {COURSE_WEIGHTS[key].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2 space-y-1">
                    {index === 0 && <Label className="text-xs">Grade</Label>}
                    <select
                      aria-label={`Class ${index + 1} grade`}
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
                  <div className="col-span-2 space-y-1">
                    {index === 0 && <Label className="text-xs">Credit</Label>}
                    <Input
                      aria-label={`Class ${index + 1} credit`}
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
                      aria-label={`Remove class ${index + 1}`}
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
              <Plus className="h-4 w-4 mr-2" /> Add class
            </Button>
          </>
        }
        results={
          <>
            <ResultRow label="Classes counted" value={`${unweighted.counted}`} />
            <ResultRow label="Total credits" value={unweighted.totalCredits.toFixed(1)} />
            <ResultRow label="Unweighted GPA" value={unweighted.gpa.toFixed(2)} />
            <ResultRow
              label="Bonus from honors/AP"
              value={`+${(weighted.gpa - unweighted.gpa).toFixed(2)}`}
            />
            <ResultRow
              emphasis
              label="Weighted GPA"
              value={weighted.gpa.toFixed(2)}
              hint={`Unweighted ${unweighted.gpa.toFixed(2)} on the 4.0 scale. Colleges often recalculate using the unweighted figure.`}
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
