import { useEffect, useState, type RefObject } from "react";
import { BadgeCheck, BookOpen, FlaskConical, Gauge, ListTree } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type TechMeta = {
  difficulty?: "Beginner" | "Intermediate" | "Advanced" | string;
  prerequisites?: string[];
  tested_on?: string;
  reviewed_by?: string;
  author_role?: string;
  quick_answer?: string;
  query_code?: string;
  content_format?: string;
};

export type TocItem = { id: string; text: string; level: number };

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "section";

/**
 * Enhances rendered technical article HTML in place:
 * heading anchors (for the table of contents), copy buttons on code blocks,
 * and Mermaid diagrams drawn from <pre class="mermaid"> or ```mermaid blocks.
 */
export function useTechEnhancements(ref: RefObject<HTMLElement>, enabled: boolean, html: string) {
  const [toc, setToc] = useState<TocItem[]>([]);

  useEffect(() => {
    const root = ref.current;
    if (!enabled || !root) return;

    // 1. Heading anchors
    const used = new Set<string>();
    const items: TocItem[] = [];
    root.querySelectorAll("h2, h3").forEach((h) => {
      const text = h.textContent?.trim() ?? "";
      if (!text) return;
      let id = h.id || slug(text);
      while (used.has(id)) id += "-x";
      used.add(id);
      h.id = id;
      (h as HTMLElement).style.scrollMarginTop = "96px";
      items.push({ id, text, level: h.tagName === "H2" ? 2 : 3 });
    });
    setToc(items);

    // 2. Mermaid diagrams
    const diagrams: HTMLElement[] = [];
    root.querySelectorAll("code.language-mermaid").forEach((code) => {
      const pre = code.closest("pre");
      const div = document.createElement("div");
      div.className = "mermaid";
      div.textContent = code.textContent ?? "";
      (pre ?? code).replaceWith(div);
    });
    root.querySelectorAll<HTMLElement>("pre.mermaid, div.mermaid").forEach((el) => {
      if (el.dataset.processed) return;
      el.classList.add("tech-diagram");
      diagrams.push(el);
    });
    if (diagrams.length) {
      import("mermaid").then(({ default: mermaid }) => {
        const dark = document.documentElement.classList.contains("dark");
        mermaid.initialize({ startOnLoad: false, theme: dark ? "dark" : "neutral", securityLevel: "strict" });
        mermaid.run({ nodes: diagrams }).catch((e) => console.warn("diagram render failed", e));
      });
    }

    // 3. Copy buttons on code blocks
    root.querySelectorAll("pre").forEach((pre) => {
      if (pre.classList.contains("mermaid") || pre.querySelector(".tech-copy")) return;
      const code = pre.querySelector("code");
      const lang = code?.className.match(/language-(\w+)/)?.[1];
      pre.classList.add("tech-code");
      if (lang) pre.dataset.lang = lang;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tech-copy";
      btn.textContent = "Copy";
      btn.addEventListener("click", () => {
        navigator.clipboard.writeText((code ?? pre).textContent ?? "").then(() => {
          btn.textContent = "Copied";
          setTimeout(() => (btn.textContent = "Copy"), 1500);
        });
      });
      pre.appendChild(btn);
    });
  }, [ref, enabled, html]);

  return toc;
}

export function TechMetaBar({ meta, updatedAt }: { meta: TechMeta; updatedAt?: string }) {
  return (
    <div className="space-y-4 mb-8">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {meta.difficulty && (
          <Badge variant="outline" className="gap-1"><Gauge className="h-3.5 w-3.5" />{meta.difficulty}</Badge>
        )}
        {meta.tested_on && (
          <Badge variant="outline" className="gap-1"><FlaskConical className="h-3.5 w-3.5" />Tested on {meta.tested_on}</Badge>
        )}
        {meta.reviewed_by && (
          <Badge variant="outline" className="gap-1"><BadgeCheck className="h-3.5 w-3.5" />Reviewed by {meta.reviewed_by}</Badge>
        )}
        {updatedAt && (
          <span className="text-muted-foreground">Last updated {new Date(updatedAt).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" })}</span>
        )}
      </div>

      {meta.prerequisites && meta.prerequisites.length > 0 && (
        <div className="rounded-lg border border-border bg-muted/40 p-4">
          <p className="flex items-center gap-2 font-semibold text-sm mb-2"><BookOpen className="h-4 w-4" />Before you start</p>
          <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
            {meta.prerequisites.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}

      {meta.quick_answer && (
        <div className="rounded-lg border-l-4 border-primary bg-primary/5 p-4">
          <p className="font-semibold text-sm mb-1">Quick answer</p>
          <p className="text-foreground leading-relaxed">{meta.quick_answer}</p>
        </div>
      )}
    </div>
  );
}

export function TechToc({ items }: { items: TocItem[] }) {
  const [active, setActive] = useState<string>("");
  useEffect(() => {
    if (!items.length) return;
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-90px 0px -70% 0px" },
    );
    items.forEach((i) => { const el = document.getElementById(i.id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [items]);

  if (items.length < 3) return null;
  return (
    <details open className="rounded-lg border border-border bg-muted/30 p-4 text-sm group">
      <summary className="flex items-center gap-2 font-semibold cursor-pointer list-none">
        <ListTree className="h-4 w-4" />On this page
        <span className="ml-auto text-xs text-muted-foreground">{items.length} sections</span>
      </summary>
    <nav aria-label="On this page" className="mt-3">
      <ol className="space-y-1.5">
        {items.map((i) => (
          <li key={i.id} className={i.level === 3 ? "pl-4" : ""}>
            <a
              href={`#${i.id}`}
              className={`block leading-snug hover:text-primary ${active === i.id ? "text-primary font-medium" : "text-muted-foreground"}`}
            >
              {i.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
    </details>
  );
}
