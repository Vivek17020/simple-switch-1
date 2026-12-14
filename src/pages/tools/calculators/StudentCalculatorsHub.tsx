import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { ToolBreadcrumb } from "@/components/tools/tool-breadcrumb";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { STUDENT_TOOLS } from "@/pages/tools/calculators/student-tools";
import { PAYROLL_TOOLS } from "@/pages/tools/calculators/payroll-tools";

const SITE = "https://www.thebulletinbriefs.in";
const PATH = "/calculators/student";
const TITLE = "Student Calculators – GPA, Grades & Final Exam";
const DESCRIPTION =
  "Free student calculators for GPA, weighted grades, semester grades and final exam scores. No sign-up, instant results, and every formula explained on the page.";

export default function StudentCalculatorsHub() {
  const url = `${SITE}${PATH}`;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Helmet>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta name="robots" content="index, follow, max-image-preview:large" />
        <link rel="canonical" href={url} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={url} />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>

      <BreadcrumbSchema
        items={[
          { name: "Home", url: SITE },
          { name: "Calculators", url: `${SITE}/calculators` },
          { name: "Student", url },
        ]}
      />

      <Navbar />

      <main className="flex-1 container py-8 md:py-12">
        <div className="max-w-4xl mx-auto">
          <ToolBreadcrumb
            items={[{ label: "Calculators", url: "/calculators" }, { label: "Student" }]}
          />

          <header className="mb-8">
            <h1 className="text-3xl md:text-5xl font-bold mb-4 bg-gradient-primary bg-clip-text text-transparent">
              Student Calculators
            </h1>
            <p className="text-lg text-muted-foreground">
              Everything you need to work out where you stand: GPA on the 4.0 scale, weighted course
              grades from your syllabus, semester grades, and the exact score you need on the final.
              All free, all instant, and all calculated in your browser — no grades are ever
              uploaded.
            </p>
          </header>

          <section>
            <h2 className="text-2xl md:text-3xl font-bold mb-6">Grade &amp; GPA tools</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {STUDENT_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.slug}
                    to={tool.url}
                    className="group rounded-lg border border-border p-5 hover:border-primary transition-colors"
                  >
                    <Icon className="h-6 w-6 mb-3 text-primary" />
                    <h3 className="font-semibold mb-1 group-hover:text-primary transition-colors">
                      {tool.title}
                    </h3>
                    <p className="text-sm text-muted-foreground mb-2">{tool.description}</p>
                    <span className="text-xs font-medium text-primary">{tool.highlight}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">Which one do I need?</h2>
            <div className="space-y-3 text-muted-foreground leading-relaxed">
              <p>
                <Link to="/calculators/student/gpa-calculator" className="text-primary hover:underline">
                  GPA calculator
                </Link>{" "}
                — you are in college and your courses are measured in credit hours.
              </p>
              <p>
                <Link
                  to="/calculators/student/high-school-gpa-calculator"
                  className="text-primary hover:underline"
                >
                  High school GPA calculator
                </Link>{" "}
                — you need both a weighted and an unweighted GPA, with honors and AP bonuses.
              </p>
              <p>
                <Link
                  to="/calculators/student/final-grade-calculator"
                  className="text-primary hover:underline"
                >
                  Final grade calculator
                </Link>{" "}
                — you want to know the score you need on one last exam to pass or hit a target.
              </p>
              <p>
                <Link
                  to="/calculators/student/semester-grade-calculator"
                  className="text-primary hover:underline"
                >
                  Semester grade calculator
                </Link>{" "}
                — your school blends two quarter grades with a semester exam.
              </p>
              <p>
                <Link
                  to="/calculators/student/weighted-grade-calculator"
                  className="text-primary hover:underline"
                >
                  Weighted grade calculator
                </Link>{" "}
                — your syllabus splits the grade into categories like homework, quizzes and exams.
              </p>
            </div>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">
              How grades, semesters and GPA fit together
            </h2>
            <div className="space-y-4 text-muted-foreground leading-relaxed">
              <p>
                The chain runs in one direction. Individual assignments roll up into weighted
                syllabus categories, those produce a course percentage, the course percentage becomes
                a letter grade, and letter grades — multiplied by credit hours — become your GPA.
                Every step loses information, which is why checking each stage separately gives you a
                much clearer picture than staring at a single number in a gradebook.
              </p>
              <p>
                A practical order to use these tools: start with the weighted grade calculator to
                establish your real standing in each class. Take that figure into the final grade
                calculator to find what each remaining exam has to deliver. If your school uses
                quarters, run the semester grade calculator to see the number that will actually be
                recorded. Finally, drop your letter grades into the GPA calculator — the college or
                high school version — to see the effect on your transcript.
              </p>
              <p>
                Because GPA is credit-weighted, effort is not evenly rewarded. A grade improvement in
                a four-credit class is worth four times as much as the same improvement in a
                one-credit elective. Knowing your numbers early in the term is what makes that
                trade-off actionable rather than academic.
              </p>
            </div>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">Explore more calculators</h2>
            <p className="text-muted-foreground mb-4">
              Working part-time or freelancing while you study? These pay tools use current US
              federal tax brackets and FICA rates.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {PAYROLL_TOOLS.map((tool) => (
                <Link
                  key={tool.slug}
                  to={tool.url}
                  className="rounded-lg border border-border p-4 hover:border-primary transition-colors"
                >
                  <span className="font-medium">{tool.title}</span>
                  <p className="text-sm text-muted-foreground mt-1">{tool.highlight}</p>
                </Link>
              ))}
            </div>
            <p className="mt-6 text-sm">
              <Link to="/calculators" className="text-primary hover:underline">
                Browse all calculators
              </Link>{" "}
              ·{" "}
              <Link to="/tools" className="text-primary hover:underline">
                PDF &amp; image tools for students
              </Link>
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
