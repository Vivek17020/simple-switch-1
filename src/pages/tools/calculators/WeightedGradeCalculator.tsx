import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { CalculatorPage } from "@/components/tools/calculator-page";
import { CalculatorShell, ResultRow } from "@/components/tools/calculator-shell";
import {
  calculateWeightedAverage,
  percentToPoints,
  pctText,
  type WeightedCategory,
} from "@/lib/grades";
import { relatedStudentTools } from "./student-tools";

const PATH = "/calculators/student/weighted-grade-calculator";

let idCounter = 0;
const newCategory = (name = "", score = "", weight = ""): WeightedCategory => ({
  id: `w${++idCounter}`,
  name,
  score,
  weight,
});

export default function WeightedGradeCalculator() {
  const [categories, setCategories] = useState<WeightedCategory[]>([
    newCategory("Homework", "92", "15"),
    newCategory("Quizzes", "85", "15"),
    newCategory("Projects", "88", "20"),
    newCategory("Midterm", "79", "20"),
    newCategory("Final exam", "84", "30"),
  ]);

  const result = useMemo(() => calculateWeightedAverage(categories), [categories]);

  const update = (id: string, patch: Partial<WeightedCategory>) =>
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <CalculatorPage
      metaTitle="Weighted Grade Calculator – Category Weights"
      metaDescription="Free weighted grade calculator. Enter your homework, quiz, project and exam scores with their syllabus weights to get your true overall course grade and letter grade."
      path={PATH}
      h1="Weighted Grade Calculator"
      intro="Most syllabi split your course grade into weighted categories — homework 15%, exams 50%, and so on. Averaging those percentages directly gives the wrong answer. Enter each category with its weight below to get the grade your instructor will actually record."
      applicationCategory="EducationalApplication"
      breadcrumbs={[
        { label: "Calculators", url: "/calculators" },
        { label: "Student", url: "/calculators/student" },
        { label: "Weighted Grade Calculator" },
      ]}
      howTo={{
        name: "How to Calculate a Weighted Grade",
        description:
          "Calculate an overall course grade from category scores and their syllabus weights.",
        steps: [
          {
            name: "Copy the categories from your syllabus",
            text: "Homework, quizzes, labs, projects, midterms and the final each usually have a fixed weight.",
          },
          {
            name: "Enter your average score in each category",
            text: "Use the percentage for that category as a whole, not a single assignment.",
          },
          {
            name: "Enter each category weight",
            text: "The weights should add up to 100% once all categories are listed.",
          },
          {
            name: "Read your overall grade",
            text: "You get the weighted percentage, the letter grade and the grade points it earns.",
          },
        ],
      }}
      sections={[
        {
          heading: "Why a plain average is wrong",
          body: (
            <>
              <p>
                A weighted grade multiplies each category score by its share of the course, adds the
                results, and divides by the total weight:
              </p>
              <p className="font-mono text-sm bg-muted p-4 rounded-md text-foreground">
                Grade = Σ (score × weight) ÷ Σ weight
              </p>
              <p>
                <strong className="text-foreground">Worked example.</strong> Homework 92% at 15%,
                quizzes 85% at 15%, projects 88% at 20%, midterm 79% at 20% and final 84% at 30%
                gives 13.8 + 12.75 + 17.6 + 15.8 + 25.2 ={" "}
                <strong className="text-foreground">85.15%</strong>. A plain average of those five
                scores would be 85.6% — close here, but the gap widens fast when your strongest
                category is also your lightest.
              </p>
            </>
          ),
        },
        {
          heading: "Reading your syllabus correctly",
          body: (
            <ul className="list-disc list-inside space-y-2">
              <li>
                <strong className="text-foreground">Weights must total 100%.</strong> If yours do
                not, you have missed a category — the calculator shows how much weight is
                unaccounted for.
              </li>
              <li>
                <strong className="text-foreground">Points-based courses are different.</strong> If
                everything is out of a shared point total, just divide points earned by points
                possible; weights do not apply.
              </li>
              <li>
                <strong className="text-foreground">Watch for dropped scores.</strong> "Lowest quiz
                dropped" means you should compute the category average without it.
              </li>
              <li>
                <strong className="text-foreground">Participation counts.</strong> It is small but
                usually free marks, and students routinely forget to include it.
              </li>
            </ul>
          ),
        },
        {
          heading: "Using weights to decide where to study",
          body: (
            <>
              <p>
                Weighting tells you the return on effort. Raising a 30%-weighted final by ten points
                adds three points to your course grade; the same improvement in a 5% homework
                category adds half a point. Late in a term, always spend your remaining hours on the
                heaviest outstanding assessment.
              </p>
              <p>
                Once you know your true current standing, the{" "}
                <a href="/calculators/student/final-grade-calculator" className="text-primary hover:underline">
                  final grade calculator
                </a>{" "}
                converts it into the exact exam score you need for the grade you are chasing.
              </p>
            </>
          ),
        },
        {
          heading: "From course grade to GPA",
          body: (
            <p>
              Your weighted course percentage maps to a letter grade and then to grade points. Enter
              those letter grades into the{" "}
              <a href="/calculators/student/gpa-calculator" className="text-primary hover:underline">
                GPA calculator
              </a>{" "}
              with your credit hours to see the effect on your term and cumulative GPA, or the{" "}
              <a href="/calculators/student/high-school-gpa-calculator" className="text-primary hover:underline">
                high school GPA calculator
              </a>{" "}
              if you need weighted honors and AP figures. For schools that blend quarters with a
              semester exam, use the{" "}
              <a href="/calculators/student/semester-grade-calculator" className="text-primary hover:underline">
                semester grade calculator
              </a>
              .
            </p>
          ),
        },
      ]}
      faqs={[
        {
          question: "How do you calculate a weighted grade?",
          answer:
            "Multiply each category score by its weight, add those products together, then divide by the total of the weights. For example 92% at 15% plus 84% at 30% and so on, divided by 100.",
        },
        {
          question: "What if my category weights do not add up to 100%?",
          answer:
            "You are probably missing a category from your syllabus. The calculator still returns a correct average of what you entered by dividing by the total weight, and shows you how much weight is unaccounted for.",
        },
        {
          question: "What is the difference between weighted and points-based grading?",
          answer:
            "Weighted grading fixes each category's share of the final grade in advance. Points-based grading simply totals all points earned over all points possible, so a large assignment automatically carries more influence.",
        },
        {
          question: "How do I find my average in one category?",
          answer:
            "Add up your scores in that category and divide by the number of items, or divide total points earned by total points possible if the assignments differ in size. Exclude any score your syllabus says is dropped.",
        },
        {
          question: "Does this work for high school and college?",
          answer:
            "Yes. Category weighting works the same way at both levels — the only difference is which categories your syllabus lists and how they are weighted.",
        },
        {
          question: "Is this weighted grade calculator free?",
          answer:
            "Yes. It is free, needs no account, and runs entirely in your browser, so nothing you type is uploaded or saved.",
        },
      ]}
      relatedTools={relatedStudentTools(PATH)}
    >
      <CalculatorShell
        title="Enter your syllabus categories"
        description="Scores and weights — your true course grade updates instantly."
        inputs={
          <>
            <div className="space-y-3">
              {categories.map((category, index) => (
                <div key={category.id} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-5 space-y-1">
                    {index === 0 && <Label className="text-xs">Category</Label>}
                    <Input
                      aria-label={`Category ${index + 1} name`}
                      placeholder="Homework"
                      value={category.name}
                      onChange={(e) => update(category.id, { name: e.target.value })}
                    />
                  </div>
                  <div className="col-span-3 space-y-1">
                    {index === 0 && <Label className="text-xs">Score %</Label>}
                    <Input
                      aria-label={`Category ${index + 1} score`}
                      type="number"
                      min="0"
                      max="150"
                      step="0.1"
                      value={category.score}
                      onChange={(e) => update(category.id, { score: e.target.value })}
                    />
                  </div>
                  <div className="col-span-3 space-y-1">
                    {index === 0 && <Label className="text-xs">Weight %</Label>}
                    <Input
                      aria-label={`Category ${index + 1} weight`}
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={category.weight}
                      onChange={(e) => update(category.id, { weight: e.target.value })}
                    />
                  </div>
                  <div className="col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove category ${index + 1}`}
                      disabled={categories.length <= 1}
                      onClick={() =>
                        setCategories((prev) => prev.filter((c) => c.id !== category.id))
                      }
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
              onClick={() => setCategories((prev) => [...prev, newCategory()])}
            >
              <Plus className="h-4 w-4 mr-2" /> Add category
            </Button>
          </>
        }
        results={
          <>
            <ResultRow label="Total weight entered" value={`${result.totalWeight.toFixed(0)}%`} />
            <ResultRow
              label="Weight unaccounted for"
              value={`${result.remainingWeight.toFixed(0)}%`}
            />
            <ResultRow label="Letter grade" value={result.letter} />
            <ResultRow
              label="Grade points (4.0)"
              value={percentToPoints(result.overall).toFixed(1)}
            />
            <ResultRow
              emphasis
              label="Overall course grade"
              value={pctText(result.overall)}
              hint={
                result.remainingWeight > 0
                  ? `${result.remainingWeight.toFixed(0)}% of the course weight is not listed yet — add the missing categories for an exact grade.`
                  : "All 100% of the course weight is accounted for."
              }
            />
          </>
        }
      />
    </CalculatorPage>
  );
}
