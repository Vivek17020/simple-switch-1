import { ReactNode } from "react";
import { Helmet } from "react-helmet-async";
import { LucideIcon } from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { ToolBreadcrumb } from "@/components/tools/tool-breadcrumb";
import { RelatedTools } from "@/components/tools/related-tools";
import { AdSlot } from "@/components/tools/ad-slot";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { SoftwareApplicationSchema } from "@/components/seo/software-application-schema";
import { HowToSchema } from "@/components/seo/how-to-schema";

const SITE = "https://www.thebulletinbriefs.in";

export interface CalculatorFaq {
  question: string;
  answer: string;
}

export interface CalculatorSection {
  heading: string;
  body: ReactNode;
}

export interface CalculatorHowToStep {
  name: string;
  text: string;
}

export interface CalculatorRelatedTool {
  title: string;
  description: string;
  url: string;
  icon: LucideIcon;
}

interface CalculatorPageProps {
  /** <title> tag, keep under 60 characters */
  metaTitle: string;
  metaDescription: string;
  /** Route path, e.g. "/calculators/payroll/overtime-pay-calculator" */
  path: string;
  h1: string;
  intro: string;
  breadcrumbs: { label: string; url?: string }[];
  /** The interactive calculator itself */
  children: ReactNode;
  howTo: { name: string; description: string; steps: CalculatorHowToStep[] };
  sections: CalculatorSection[];
  faqs: CalculatorFaq[];
  relatedTools: CalculatorRelatedTool[];
  applicationCategory?: string;
}

export function CalculatorPage({
  metaTitle,
  metaDescription,
  path,
  h1,
  intro,
  breadcrumbs,
  children,
  howTo,
  sections,
  faqs,
  relatedTools,
  applicationCategory = "FinanceApplication",
}: CalculatorPageProps) {
  const url = `${SITE}${path}`;

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };

  const schemaCrumbs = [
    { name: "Home", url: SITE },
    ...breadcrumbs.map((b) => ({
      name: b.label,
      url: b.url ? `${SITE}${b.url}` : url,
    })),
  ];

  const midpoint = Math.ceil(sections.length / 2);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Helmet>
        <title>{metaTitle}</title>
        <meta name="description" content={metaDescription} />
        <meta name="robots" content="index, follow, max-image-preview:large" />
        <link rel="canonical" href={url} />
        <meta property="og:title" content={metaTitle} />
        <meta property="og:description" content={metaDescription} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={url} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={metaTitle} />
        <meta name="twitter:description" content={metaDescription} />
        <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>
      </Helmet>

      <BreadcrumbSchema items={schemaCrumbs} />
      <SoftwareApplicationSchema
        name={h1}
        description={metaDescription}
        url={url}
        applicationCategory={applicationCategory}
      />
      <HowToSchema name={howTo.name} description={howTo.description} steps={howTo.steps} />

      <Navbar />

      <main className="flex-1 container py-8 md:py-12">
        <div className="max-w-4xl mx-auto">
          <ToolBreadcrumb items={breadcrumbs} />

          <header className="mb-8">
            <h1 className="text-3xl md:text-5xl font-bold mb-4 bg-gradient-primary bg-clip-text text-transparent">
              {h1}
            </h1>
            <p className="text-lg text-muted-foreground">{intro}</p>
          </header>

          {children}

          <AdSlot placement="calculator-result" className="my-8" />

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">{howTo.name}</h2>
            <ol className="list-decimal list-inside space-y-2 text-muted-foreground">
              {howTo.steps.map((step) => (
                <li key={step.name}>
                  <span className="text-foreground font-medium">{step.name}:</span> {step.text}
                </li>
              ))}
            </ol>
          </section>

          {sections.slice(0, midpoint).map((section) => (
            <section key={section.heading} className="mt-12">
              <h2 className="text-2xl md:text-3xl font-bold mb-4">{section.heading}</h2>
              <div className="space-y-4 text-muted-foreground leading-relaxed">{section.body}</div>
            </section>
          ))}

          <AdSlot placement="calculator-mid" className="my-8" />

          {sections.slice(midpoint).map((section) => (
            <section key={section.heading} className="mt-12">
              <h2 className="text-2xl md:text-3xl font-bold mb-4">{section.heading}</h2>
              <div className="space-y-4 text-muted-foreground leading-relaxed">{section.body}</div>
            </section>
          ))}

          <section className="mt-12">
            <h2 className="text-2xl md:text-3xl font-bold mb-6">Frequently Asked Questions</h2>
            <div className="space-y-6">
              {faqs.map((faq) => (
                <div key={faq.question} className="border-b border-border pb-6 last:border-0">
                  <h3 className="text-lg font-semibold mb-2">{faq.question}</h3>
                  <p className="text-muted-foreground leading-relaxed">{faq.answer}</p>
                </div>
              ))}
            </div>
          </section>

          <RelatedTools tools={relatedTools} />

          <AdSlot placement="calculator-end" className="mt-10" />

          <p className="mt-10 text-xs text-muted-foreground">
            This calculator provides estimates for general informational purposes only and is not tax,
            legal, or financial advice. Verify figures with your employer, payroll provider, or a
            qualified professional before acting on them.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
