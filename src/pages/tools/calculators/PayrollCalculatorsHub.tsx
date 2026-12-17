import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { ToolBreadcrumb } from "@/components/tools/tool-breadcrumb";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { PAYROLL_TOOLS } from "@/pages/tools/calculators/payroll-tools";

const SITE = "https://www.thebulletinbriefs.in";
const PATH = "/calculators/payroll";
const TITLE = "Payroll Calculators: Overtime, Paycheck & Salary";
const DESCRIPTION =
  "Free payroll calculators for overtime pay, hourly paycheck take-home and salary-to-hourly conversion, using current federal tax brackets and FICA rates.";

export default function PayrollCalculatorsHub() {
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
          { name: "Payroll", url },
        ]}
      />

      <Navbar />

      <main className="flex-1 container py-8 md:py-12">
        <div className="max-w-4xl mx-auto">
          <ToolBreadcrumb
            items={[{ label: "Calculators", url: "/calculators" }, { label: "Payroll" }]}
          />

          <header className="mb-8">
            <h1 className="text-3xl md:text-5xl font-bold mb-4 bg-gradient-primary bg-clip-text text-transparent">
              Payroll Calculators
            </h1>
            <p className="text-lg text-muted-foreground">
              Estimate overtime, per-paycheck take-home pay and hourly equivalents of an annual
              salary. Each calculator shows the formula it uses so you can verify the result against
              your own pay stub.
            </p>
          </header>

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
                  <h2 className="font-semibold mb-1 group-hover:text-primary transition-colors">
                    {tool.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">{tool.description}</p>
                  <p className="mt-2 text-xs uppercase tracking-wide text-primary">
                    {tool.highlight}
                  </p>
                </Link>
              );
            })}
          </div>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">How these calculators work</h2>
            <div className="space-y-4 text-muted-foreground leading-relaxed">
              <p>
                Gross pay is calculated first from your hours and rate, including any overtime
                premium. Federal income tax is then estimated with the current marginal brackets for
                your filing status, and Social Security (6.2%) and Medicare (1.45%) are applied to
                the taxable wage base.
              </p>
              <p>
                State and local taxes vary widely and are not included, so treat the take-home
                figures as estimates. Everything runs locally in your browser — no pay data is sent
                to a server or stored.
              </p>
            </div>
          </section>

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">Explore more</h2>
            <p className="text-muted-foreground">
              Employed and self-employed at once? Run your wages through the{" "}
              <Link to="/calculators/payroll/hourly-paycheck-calculator" className="text-primary hover:underline">
                hourly paycheck calculator
              </Link>{" "}
              and your contract work through the{" "}
              <Link to="/calculators/payroll/freelance-rate-calculator" className="text-primary hover:underline">
                freelance rate calculator
              </Link>
              . You can also browse{" "}
              <Link to="/calculators" className="text-primary hover:underline">
                all free calculators
              </Link>{" "}
              or our{" "}
              <Link to="/tools" className="text-primary hover:underline">
                free online tools
              </Link>
              , including the{" "}
              <Link to="/tools/ats-resume-checker" className="text-primary hover:underline">
                ATS resume checker
              </Link>
              .
            </p>
          </section>

          <p className="mt-10 text-xs text-muted-foreground">
            These calculators provide estimates for general informational purposes only and are not
            tax, legal, or financial advice.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
