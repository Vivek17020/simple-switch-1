import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { ToolBreadcrumb } from "@/components/tools/tool-breadcrumb";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { PAYROLL_TOOLS } from "@/pages/tools/calculators/payroll-tools";
import { STUDENT_TOOLS } from "@/pages/tools/calculators/student-tools";

const SITE = "https://www.thebulletinbriefs.in";
const PATH = "/calculators";
const TITLE = "Free Online Calculators for Pay, Salary & Taxes";
const DESCRIPTION =
  "Free online calculators for payroll, overtime, hourly pay and salary conversions. No sign-up, instant results, and clear explanations of every formula used.";

export default function CalculatorsHub() {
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
          { name: "Calculators", url },
        ]}
      />

      <Navbar />

      <main className="flex-1 container py-8 md:py-12">
        <div className="max-w-4xl mx-auto">
          <ToolBreadcrumb items={[{ label: "Calculators" }]} />

          <header className="mb-8">
            <h1 className="text-3xl md:text-5xl font-bold mb-4 bg-gradient-primary bg-clip-text text-transparent">
              Free Online Calculators
            </h1>
            <p className="text-lg text-muted-foreground">
              Simple, accurate calculators that run entirely in your browser. Nothing is uploaded,
              nothing is stored, and every formula is explained on the page so you can check the
              maths yourself.
            </p>
          </header>

          <section className="mt-10">
            <h2 className="text-2xl md:text-3xl font-bold mb-2">Payroll &amp; pay calculators</h2>
            <p className="text-muted-foreground mb-6">
              Work out overtime, take-home pay and salary equivalents using current federal tax
              brackets and FICA rates.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {PAYROLL_TOOLS.map((tool) => {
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
                    <p className="text-sm text-muted-foreground">{tool.description}</p>
                  </Link>
                );
              })}
            </div>
            <p className="mt-4 text-sm">
              <Link to="/calculators/payroll" className="text-primary hover:underline">
                Browse all payroll calculators
              </Link>
            </p>
          </section>

          <section className="mt-12">
            <Link to="/calculators/exam-age-eligibility-calculator" className="block rounded-lg border-2 border-primary p-5 hover:bg-muted transition-colors">
              <h2 className="text-xl font-bold mb-1">Government Exam Age &amp; Attempt Calculator</h2>
              <p className="text-sm text-muted-foreground">Check age eligibility and attempts left for UPSC, SSC, RRB and bank exams.</p>
            </Link>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-2">Student calculators</h2>
            <p className="text-muted-foreground mb-6">
              GPA, weighted grades, semester grades and the score you need on the final.
            </p>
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
                    <p className="text-sm text-muted-foreground">{tool.description}</p>
                  </Link>
                );
              })}
            </div>
            <p className="mt-4 text-sm">
              <Link to="/calculators/student" className="text-primary hover:underline">
                Browse all student calculators
              </Link>
            </p>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">Which calculator do I need?</h2>
            <div className="space-y-3 text-muted-foreground leading-relaxed">
              <p>
                <Link to="/calculators/payroll/overtime-pay-calculator" className="text-primary hover:underline">
                  Overtime pay calculator
                </Link>{" "}
                — you are paid hourly and worked more than 40 hours in a week.
              </p>
              <p>
                <Link to="/calculators/payroll/hourly-paycheck-calculator" className="text-primary hover:underline">
                  Hourly paycheck calculator
                </Link>{" "}
                — you want to know what actually lands in your bank account each pay period.
              </p>
              <p>
                <Link to="/calculators/payroll/salary-to-hourly-calculator" className="text-primary hover:underline">
                  Salary to hourly calculator
                </Link>{" "}
                — you are comparing a salaried offer with an hourly one.
              </p>
              <p>
                <Link to="/calculators/payroll/freelance-rate-calculator" className="text-primary hover:underline">
                  Freelance rate calculator
                </Link>{" "}
                — you are self-employed and need to price your work so taxes and unbillable time are
                covered.
              </p>
              <p>
                <Link to="/calculators/student/gpa-calculator" className="text-primary hover:underline">
                  GPA calculator
                </Link>{" "}
                — you are a student working out your semester or cumulative grade point average.
              </p>
              <p>
                <Link to="/calculators/student/final-grade-calculator" className="text-primary hover:underline">
                  Final grade calculator
                </Link>{" "}
                — you need to know the exam score required to hit a target course grade.
              </p>
            </div>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">More free tools</h2>
            <p className="text-muted-foreground">
              Beyond calculators we also host free PDF, image and career tools — including an{" "}
              <Link to="/tools/ats-resume-checker" className="text-primary hover:underline">
                ATS resume checker
              </Link>{" "}
              and a full set of{" "}
              <Link to="/tools" className="text-primary hover:underline">
                online file conversion tools
              </Link>
              .
            </p>
          </section>

        </div>
      </main>

      <Footer />
    </div>
  );
}
