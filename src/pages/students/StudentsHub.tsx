import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { STAGES, ClassStage } from "@/lib/school-classes";
import { useSchoolResources } from "@/hooks/use-school-resources";
import { ResourceCard } from "@/components/students/ResourceCard";
import { TrendingHackathons } from "@/components/hackathons/TrendingHackathons";

const SITE = "https://www.thebulletinbriefs.in";
const TITLE = "Class 1 to 12 Study Resources – Notes, Worksheets & Books";
const DESC =
  "Free class-wise notes, printable worksheets, sample papers, recommended books and exam updates for Class 1 to 12 students and parents. CBSE, ICSE and State boards.";

export default function StudentsHub() {
  const { data: featured = [] } = useSchoolResources({ featured: true });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Helmet>
        <title>{TITLE}</title>
        <meta name="description" content={DESC} />
        <link rel="canonical" href={`${SITE}/students`} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESC} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>
      <BreadcrumbSchema items={[{ name: "Home", url: SITE }, { name: "Students", url: `${SITE}/students` }]} />
      <Navbar />
      <main className="flex-1 container py-8 md:py-12">
        <header className="max-w-3xl mb-10">
          <h1 className="text-3xl md:text-5xl font-bold mb-4">Class 1 to 12 Study Resources</h1>
          <p className="text-lg text-muted-foreground">
            Pick your class to find notes, printable worksheets, sample papers, the right books and the latest
            exam updates — for students and for parents helping at home.
          </p>
        </header>

        {(Object.keys(STAGES) as ClassStage[]).map((k) => {
          const s = STAGES[k];
          const classes = Array.from({ length: s.range[1] - s.range[0] + 1 }, (_, i) => s.range[0] + i);
          return (
            <section key={k} className="mb-10">
              <h2 className="text-2xl font-bold mb-1">{s.title}</h2>
              <p className="text-muted-foreground mb-4">{s.blurb}</p>
              <div className="flex flex-wrap gap-3">
                {classes.map((n) => (
                  <Link
                    key={n}
                    to={`/students/class-${n}`}
                    className="rounded-lg border border-border px-5 py-3 font-medium hover:border-primary hover:text-primary transition-colors"
                  >
                    Class {n}
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        <TrendingHackathons />

        {featured.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-bold mb-4">Popular right now</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.slice(0, 9).map((r) => <ResourceCard key={r.id} r={r} />)}
            </div>
          </section>
        )}

        <section className="mt-12 rounded-lg border border-border p-6">
          <h2 className="text-xl font-bold mb-2">More tools for students</h2>
          <p className="text-muted-foreground">
            <Link to="/calculators/student" className="text-primary hover:underline">Grade &amp; GPA calculators</Link> ·{" "}
            <Link to="/exambriefs" className="text-primary hover:underline">ExamBriefs practice tests</Link> ·{" "}
            <Link to="/tools" className="text-primary hover:underline">PDF &amp; image tools</Link>
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
