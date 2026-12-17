import { GraduationCap, ClipboardList, Target, Scale, School } from "lucide-react";
import type { CalculatorRelatedTool } from "@/components/tools/calculator-page";

export const STUDENT_TOOLS: (CalculatorRelatedTool & { slug: string; highlight: string })[] = [
  {
    slug: "/calculators/student/gpa-calculator",
    title: "GPA Calculator",
    description:
      "Work out your semester and cumulative GPA on the 4.0 scale from letter grades and credit hours.",
    url: "/calculators/student/gpa-calculator",
    icon: GraduationCap,
    highlight: "4.0 scale, credit weighted",
  },
  {
    slug: "/calculators/student/high-school-gpa-calculator",
    title: "High School GPA Calculator",
    description:
      "Unweighted and weighted GPA with honors and AP quality points, exactly how high schools calculate it.",
    url: "/calculators/student/high-school-gpa-calculator",
    icon: School,
    highlight: "Weighted + unweighted",
  },
  {
    slug: "/calculators/student/final-grade-calculator",
    title: "Final Grade Calculator",
    description:
      "Find the score you need on the final exam to reach the course grade you are aiming for.",
    url: "/calculators/student/final-grade-calculator",
    icon: Target,
    highlight: "What do I need on the final?",
  },
  {
    slug: "/calculators/student/semester-grade-calculator",
    title: "Semester Grade Calculator",
    description:
      "Combine quarter, midterm and final exam grades into your overall semester grade.",
    url: "/calculators/student/semester-grade-calculator",
    icon: ClipboardList,
    highlight: "Quarters + exam weighting",
  },
  {
    slug: "/calculators/student/weighted-grade-calculator",
    title: "Weighted Grade Calculator",
    description:
      "Average homework, quizzes, projects and exams using your syllabus category weights.",
    url: "/calculators/student/weighted-grade-calculator",
    icon: Scale,
    highlight: "Syllabus category weights",
  },
];

/** Related-tool cards for a student calculator page, excluding the current page. */
export function relatedStudentTools(currentSlug: string): CalculatorRelatedTool[] {
  return STUDENT_TOOLS.filter((tool) => tool.slug !== currentSlug).map(
    ({ title, description, url, icon }) => ({ title, description, url, icon })
  );
}
