import { useState, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { Upload, FileText, CheckCircle2, XCircle, AlertTriangle, Copy, Printer, ScanSearch } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { AdvancedSEOHead } from "@/components/seo/advanced-seo-head";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { SoftwareApplicationSchema } from "@/components/seo/software-application-schema";
import { ToolBreadcrumb } from "@/components/tools/tool-breadcrumb";
import { parseResume, type ResumeParseResult } from "@/lib/ats/parse-resume";
import { extract } from "@/lib/ats/keyword-extractor";
import { scoreResume, type AtsReport } from "@/lib/ats/score-engine";

const CANONICAL = "https://www.thebulletinbriefs.in/tools/ats-resume-checker";

const FAQS = [
  { q: "Why do resumes fail ATS filters despite candidates being qualified?", a: "Applicant Tracking Systems parse resumes as raw text and then rank them by how well the wording matches the job description. Qualified candidates get filtered out when their resume uses different terminology than the JD, hides content in tables/columns/images/headers that the parser can't read, or misses the exact skill names and years-of-experience phrasing the recruiter's filter is checking for." },
  { q: "Is my resume uploaded to a server?", a: "No. This tool runs 100% in your browser. Your resume and the job description never leave your device — nothing is uploaded, stored, or shared." },
  { q: "Which file formats are supported?", a: "PDF (.pdf), Word (.docx), and plain text (.txt). Text-based PDFs work best. Scanned image PDFs cannot be read by any ATS." },
  { q: "What is a good ATS match score?", a: "Aim for 75% or higher. Below 60% and most ATS ranking systems will place the resume in the bottom of the pile. 85–95% is the sweet spot — high enough to rank, low enough to avoid keyword-stuffing flags." },
  { q: "Should I use keywords exactly as written in the JD?", a: "Yes — but only when they truthfully describe your experience. ATS match on exact word forms, so 'JavaScript' and 'JS' are treated as different unless both appear. Include both the abbreviation and the expansion where natural." },
  { q: "Does this tool work for non-tech jobs?", a: "Yes. The skills dictionary covers business, marketing, finance, product, design, and general soft skills alongside technical roles. The formatting checker is role-agnostic." },
];

export default function AtsResumeChecker() {
  const [file, setFile] = useState<File | null>(null);
  const [jd, setJd] = useState("");
  const [parsed, setParsed] = useState<ResumeParseResult | null>(null);
  const [report, setReport] = useState<AtsReport | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const ok = /\.(pdf|docx|txt)$/i.test(f.name);
    if (!ok) {
      toast.error("Please upload a PDF, DOCX, or TXT file");
      return;
    }
    if (f.size > 8 * 1024 * 1024) {
      toast.error("File too large (max 8 MB)");
      return;
    }
    setFile(f);
    setReport(null);
    setParsed(null);
  };

  const analyze = async () => {
    if (!file) return toast.error("Upload your resume first");
    if (jd.trim().length < 100) return toast.error("Paste the full job description (at least 100 characters)");
    setBusy(true);
    try {
      const p = await parseResume(file);
      if (p.meta.wordCount < 20) {
        toast.error("Could not read text from this file. If it's a scanned PDF, export a text-based version.");
        setBusy(false);
        return;
      }
      const ex = extract(jd, p.text);
      const r = scoreResume(p, ex);
      setParsed(p);
      setReport(r);
      toast.success(`Analysis complete — ${r.overallScore}% match`);
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Failed to analyze resume");
    } finally {
      setBusy(false);
    }
  };

  const copyMissing = () => {
    if (!report) return;
    const missing = [
      ...report.extraction.skills.filter((s) => s.status === "missing").map((s) => s.canonical),
      ...report.extraction.freeKeywords.filter((k) => k.status === "missing").map((k) => k.word),
    ];
    if (!missing.length) return toast.info("Nothing missing — great match!");
    navigator.clipboard.writeText(missing.join(", "));
    toast.success(`Copied ${missing.length} keywords`);
  };

  const faqSchema = useMemo(() => ({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  }), []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <AdvancedSEOHead
        title="Free ATS Resume Checker — Score Your Resume vs Job Description"
        description="Instantly check your resume against any job description. Get an ATS match score, missing keywords, and formatting fixes. 100% free, private, no signup."
        canonical={CANONICAL}
        tags={["ats resume checker", "resume scanner", "ats score", "resume keyword checker", "job description match", "ats optimization"]}
      />
      <BreadcrumbSchema
        items={[
          { name: "Home", url: "https://www.thebulletinbriefs.in" },
          { name: "Tools", url: "https://www.thebulletinbriefs.in/tools/" },
          { name: "ATS Resume Checker", url: CANONICAL },
        ]}
      />
      <SoftwareApplicationSchema
        name="ATS Resume Checker"
        description="Free browser-based ATS resume checker. Match resumes against job descriptions and get actionable optimization tips."
        url={CANONICAL}
        applicationCategory="BusinessApplication"
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>
      </Helmet>

      <Navbar />

      <main className="flex-1 container py-8">
        <ToolBreadcrumb items={[{ label: "Tools", url: "/tools" }, { label: "ATS Resume Checker" }]} />

        <div className="max-w-4xl mx-auto text-center mb-10 mt-4">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">Free ATS Resume Checker</h1>
          <p className="text-lg text-muted-foreground">
            Paste any job description, upload your resume, and see exactly why ATS might reject you — with the fixes ranked by impact.
          </p>
          <p className="text-xs text-muted-foreground mt-3">
            <CheckCircle2 className="inline w-3.5 h-3.5 text-primary mr-1" />
            100% private — everything runs in your browser. Nothing uploaded.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto mb-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><Upload className="w-5 h-5" /> 1. Upload Resume</CardTitle>
              <CardDescription>PDF, DOCX or TXT — max 8 MB</CardDescription>
            </CardHeader>
            <CardContent>
              <label className="block border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary transition">
                <input type="file" accept=".pdf,.docx,.txt" onChange={onFile} className="hidden" />
                <FileText className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm">
                  {file ? <span className="font-medium">{file.name}</span> : "Click to choose file"}
                </p>
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><ScanSearch className="w-5 h-5" /> 2. Paste Job Description</CardTitle>
              <CardDescription>Full JD works best (roles, skills, requirements)</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                value={jd}
                onChange={(e) => setJd(e.target.value)}
                placeholder="Paste the complete job description here..."
                className="min-h-[140px] text-sm"
                maxLength={20000}
              />
              <p className="text-xs text-muted-foreground mt-2">{jd.length.toLocaleString()} / 20,000 chars</p>
            </CardContent>
          </Card>
        </div>

        <div className="max-w-5xl mx-auto flex justify-center mb-10">
          <Button size="lg" onClick={analyze} disabled={busy || !file || jd.length < 100} className="px-10">
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <span className="relative inline-flex items-center justify-center w-5 h-6">
                  <FileText className="w-4 h-5 text-muted-foreground" />
                  <span className="absolute left-0 right-0 h-0.5 bg-primary rounded-full animate-scan-y" />
                </span>
                Scanning resume…
              </span>
            ) : (
              "Analyze My Resume"
            )}
          </Button>
        </div>

        {report && parsed && <Results report={report} parsed={parsed} onCopyMissing={copyMissing} />}

        {/* SEO educational content */}
        <section className="max-w-3xl mx-auto mt-20 prose prose-lg dark:prose-invert">
          <h2>Why do resumes fail ATS filters despite candidates being qualified?</h2>
          <p>
            Over <strong>75% of resumes never reach a human recruiter</strong>. Corporate Applicant Tracking Systems (ATS) automatically parse and rank every resume against the job description, and qualified candidates are filtered out for reasons that have nothing to do with their ability to do the job. Understanding those reasons — and fixing them before you apply — is the single highest-leverage change any fresh graduate or career switcher can make.
          </p>

          <h3>The 5 most common ATS rejection reasons</h3>
          <ol>
            <li><strong>Missing exact keywords.</strong> ATS match on word forms, not meaning. If the JD says "JavaScript" and your resume says "JS", the parser scores it as missing.</li>
            <li><strong>Broken formatting.</strong> Tables, two-column layouts, text boxes, images and info stuffed into the header/footer get scrambled or dropped entirely by the parser.</li>
            <li><strong>Wrong file type.</strong> Scanned PDFs, images (.jpg), and Pages files often extract to garbage text. Export a text-based PDF from Word or Google Docs.</li>
            <li><strong>Missing standard section headings.</strong> ATS look for "Experience", "Education", and "Skills" as exact labels. Creative section names like "My Journey" are invisible to the parser.</li>
            <li><strong>Under- or over-stuffing.</strong> Too few keyword hits = low rank. Repeating the same keyword 10+ times = flagged as spam.</li>
          </ol>

          <h3>How this ATS resume checker works</h3>
          <p>
            The tool parses your resume the same way a real ATS does — extracting the raw text, checking for structural red flags, and scoring the result against every important term in the job description. You get:
          </p>
          <ul>
            <li>An overall match score plus four sub-scores (skills, keywords, formatting, contact info)</li>
            <li>A categorized list of missing skills (hard, soft, tools, certifications, education)</li>
            <li>Formatting warnings for tables, columns, images, headers, and missing sections</li>
            <li>A prioritized fix-list ranked by impact — so you know what to change first</li>
          </ul>

          <h3>How to optimize your resume for AI screening</h3>
          <p>
            Rewrite each bullet point using the exact terminology from the JD, but only for things you can honestly claim. Mirror the tools, certifications, and years-of-experience phrasing wherever they truly apply. Use standard section headings. Save as a text-based PDF. Keep to a single-column layout with no tables or images. Run every application through a scan like this one before you hit submit — the 5 minutes you spend here will do more for your interview rate than another 20 applications.
          </p>

          <h2>Frequently Asked Questions</h2>
          {FAQS.map((f, i) => (
            <div key={i}>
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  );
}

function Results({ report, parsed, onCopyMissing }: { report: AtsReport; parsed: ResumeParseResult; onCopyMissing: () => void }) {
  const grade = report.overallScore >= 80 ? "Excellent" : report.overallScore >= 65 ? "Good" : report.overallScore >= 50 ? "Needs work" : "Poor";
  const color = report.overallScore >= 80 ? "text-green-600" : report.overallScore >= 65 ? "text-blue-600" : report.overallScore >= 50 ? "text-amber-600" : "text-red-600";

  const matched = report.extraction.skills.filter((s) => s.status === "matched");
  const missing = report.extraction.skills.filter((s) => s.status === "missing");
  const kwMatched = report.extraction.freeKeywords.filter((k) => k.status === "matched");
  const kwMissing = report.extraction.freeKeywords.filter((k) => k.status === "missing");

  return (
    <div className="max-w-5xl mx-auto space-y-6" id="ats-report">
      <Card>
        <CardHeader>
          <CardTitle>Your ATS Report</CardTitle>
          <CardDescription>{parsed.fileName} · {parsed.meta.wordCount} words · {parsed.fileType.toUpperCase()}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-5 gap-4 mb-6">
            <div className="md:col-span-1 text-center border-r pr-4">
              <div className={`text-6xl font-bold ${color}`}>{report.overallScore}%</div>
              <div className={`text-sm font-medium mt-1 ${color}`}>{grade}</div>
              <div className="text-xs text-muted-foreground mt-1">Overall match</div>
            </div>
            <div className="md:col-span-4 grid grid-cols-2 md:grid-cols-4 gap-4">
              <SubScore label="Skills match" v={report.skillsScore} />
              <SubScore label="Keywords" v={report.keywordScore} />
              <SubScore label="Formatting" v={report.formatScore} />
              <SubScore label="Contact info" v={report.contactScore} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={onCopyMissing}><Copy className="w-4 h-4 mr-1" /> Copy missing keywords</Button>
            <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="w-4 h-4 mr-1" /> Print / save PDF</Button>
          </div>
        </CardContent>
      </Card>

      {report.fixList.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-amber-600" /> Prioritized Fix List</CardTitle>
            <CardDescription>Highest-impact changes first</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3 list-decimal pl-5">
              {report.fixList.map((f, i) => <li key={i} className="text-sm leading-relaxed">{f}</li>)}
            </ol>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="skills">
        <TabsList className="grid grid-cols-3 w-full">
          <TabsTrigger value="skills">Skills gap ({missing.length} missing)</TabsTrigger>
          <TabsTrigger value="keywords">Keywords ({kwMissing.length} missing)</TabsTrigger>
          <TabsTrigger value="format">Formatting ({report.formatIssues.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="skills">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div>
                <h4 className="font-semibold mb-2 text-red-600">Missing from your resume ({missing.length})</h4>
                <div className="flex flex-wrap gap-2">
                  {missing.length === 0 && <span className="text-sm text-muted-foreground">Nothing missing — great match.</span>}
                  {missing.map((s) => (
                    <Badge key={s.canonical} variant="destructive" className="text-xs">
                      {s.canonical} <span className="ml-1 opacity-70">×{s.jdCount} in JD</span>
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="font-semibold mb-2 text-green-600">Matched ({matched.length})</h4>
                <div className="flex flex-wrap gap-2">
                  {matched.map((s) => (
                    <Badge key={s.canonical} className="bg-green-100 text-green-800 hover:bg-green-100 text-xs">
                      <CheckCircle2 className="w-3 h-3 mr-1" /> {s.canonical}
                    </Badge>
                  ))}
                </div>
              </div>
              {report.overStuffed.length > 0 && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    <strong>Possible keyword stuffing:</strong> {report.overStuffed.join(", ")} appears very often. Some ATS flag repetition above 3% density.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="keywords">
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div>
                <h4 className="font-semibold mb-2 text-red-600">Missing JD terms ({kwMissing.length})</h4>
                <div className="flex flex-wrap gap-2">
                  {kwMissing.map((k) => (
                    <Badge key={k.word} variant="outline" className="text-xs border-red-300 text-red-700">
                      {k.word} <span className="opacity-60 ml-1">×{k.jdCount}</span>
                    </Badge>
                  ))}
                  {kwMissing.length === 0 && <span className="text-sm text-muted-foreground">All top JD terms present.</span>}
                </div>
              </div>
              <div>
                <h4 className="font-semibold mb-2 text-green-600">Present ({kwMatched.length})</h4>
                <div className="flex flex-wrap gap-2">
                  {kwMatched.map((k) => (
                    <Badge key={k.word} variant="secondary" className="text-xs">{k.word}</Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="format">
          <Card>
            <CardContent className="pt-6 space-y-3">
              {report.formatIssues.length === 0 && (
                <div className="flex items-center gap-2 text-green-700">
                  <CheckCircle2 className="w-5 h-5" /> No formatting issues detected.
                </div>
              )}
              {report.formatIssues.map((i, idx) => (
                <Alert key={idx} className={i.severity === "high" ? "border-red-300" : i.severity === "medium" ? "border-amber-300" : ""}>
                  {i.severity === "high" ? <XCircle className="h-4 w-4 text-red-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
                  <AlertDescription>
                    <strong>{i.title}</strong> — {i.detail}
                  </AlertDescription>
                </Alert>
              ))}
              <div className="grid grid-cols-3 gap-2 mt-4 text-sm">
                <ContactPill ok={report.contactFound.email} label="Email" />
                <ContactPill ok={report.contactFound.phone} label="Phone" />
                <ContactPill ok={report.contactFound.linkedin} label="LinkedIn" />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SubScore({ label, v }: { label: string; v: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1"><span>{label}</span><span className="font-medium">{v}%</span></div>
      <Progress value={v} className="h-2" />
    </div>
  );
}

function ContactPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className={`flex items-center gap-2 rounded-md border px-3 py-2 ${ok ? "border-green-300 bg-green-50 text-green-800 dark:bg-green-950/30" : "border-red-300 bg-red-50 text-red-800 dark:bg-red-950/30"}`}>
      {ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
      {label} {ok ? "found" : "missing"}
    </div>
  );
}
