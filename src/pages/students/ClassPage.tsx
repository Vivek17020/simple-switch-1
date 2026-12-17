import { useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams, Navigate } from "react-router-dom";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { STAGES, stageForClass, RESOURCE_TYPES, prettySubject } from "@/lib/school-classes";
import { useSchoolResources } from "@/hooks/use-school-resources";
import { ResourceCard } from "@/components/students/ResourceCard";
import { Button } from "@/components/ui/button";

const SITE = "https://www.thebulletinbriefs.in";

export default function ClassPage() {
  const { classSlug = "" } = useParams();
  const n = Number(classSlug.replace("class-", ""));
  const valid = Number.isInteger(n) && n >= 1 && n <= 12;
  const { data = [], isLoading } = useSchoolResources({ classLevel: valid ? n : undefined });
  const [subject, setSubject] = useState("all");
  const [type, setType] = useState("all");

  const subjects = useMemo(() => Array.from(new Set(data.map((r) => r.subject))), [data]);
  const types = useMemo(() => Array.from(new Set(data.map((r) => r.resource_type))), [data]);
  const list = data.filter((r) => (subject === "all" || r.subject === subject) && (type === "all" || r.resource_type === type));

  if (!valid) return <Navigate to="/students" replace />;
  const stage = STAGES[stageForClass(n)];
  const url = `${SITE}/students/class-${n}`;
  const title = `Class ${n} Notes, Worksheets, Sample Papers & Books`;
  const desc = `Class ${n} study resources: free notes and PDFs, printable worksheets, sample papers and recommended books for CBSE, ICSE and State boards. ${stage.parentFocus}`;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={desc.slice(0, 158)} />
        <link rel="canonical" href={url} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={desc.slice(0, 158)} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>
      <BreadcrumbSchema items={[{ name: "Home", url: SITE }, { name: "Students", url: `${SITE}/students` }, { name: `Class ${n}`, url }]} />
      <Navbar />
      <main className="flex-1 container py-8 md:py-12">
        <nav className="text-sm text-muted-foreground mb-4">
          <Link to="/students" className="hover:text-primary">Students</Link> / Class {n}
        </nav>
        <header className="max-w-3xl mb-8">
          <h1 className="text-3xl md:text-4xl font-bold mb-3">Class {n} Study Resources</h1>
          <p className="text-muted-foreground">{stage.blurb} <span className="block mt-2">For parents: {stage.parentFocus}</span></p>
        </header>

        {data.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            <Button size="sm" variant={subject === "all" ? "default" : "outline"} onClick={() => setSubject("all")}>All subjects</Button>
            {subjects.map((s) => (
              <Button key={s} size="sm" variant={subject === s ? "default" : "outline"} onClick={() => setSubject(s)}>{prettySubject(s)}</Button>
            ))}
            <span className="w-full" />
            <Button size="sm" variant={type === "all" ? "secondary" : "ghost"} onClick={() => setType("all")}>All types</Button>
            {types.map((t) => (
              <Button key={t} size="sm" variant={type === t ? "secondary" : "ghost"} onClick={() => setType(t)}>{RESOURCE_TYPES[t] ?? t}</Button>
            ))}
          </div>
        )}

        {isLoading ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : list.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((r) => <ResourceCard key={r.id} r={r} />)}</div>
        ) : (
          <p className="rounded-lg border border-border p-6 text-muted-foreground">
            New Class {n} resources are being added. Meanwhile, try our{" "}
            <Link to="/calculators/student" className="text-primary hover:underline">student calculators</Link>.
          </p>
        )}

        <section className="mt-12">
          <h2 className="text-xl font-bold mb-3">Other classes</h2>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 12 }, (_, i) => i + 1).filter((c) => c !== n).map((c) => (
              <Link key={c} to={`/students/class-${c}`} className="rounded border border-border px-3 py-1 text-sm hover:border-primary">Class {c}</Link>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
