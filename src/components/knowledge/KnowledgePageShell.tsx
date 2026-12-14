import { useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { BreadcrumbSchema } from "@/components/seo/breadcrumb-schema";
import { SITE_ORIGIN } from "@/lib/knowledge-publication";

/**
 * index.html ships a static canonical, robots and description tag. Helmet
 * appends its own rather than replacing them, which would leave a knowledge
 * page with two canonicals, two descriptions — and a noindex page with a
 * conflicting "index, follow".
 * Hide the static ones while a knowledge page is mounted, restore on unmount.
 */
function useSuppressStaticHeadTags() {
  useEffect(() => {
    const stale = Array.from(
      document.head.querySelectorAll<HTMLElement>(
        'link[rel="canonical"], meta[name="robots"], meta[name="description"]',
      ),
    ).filter((el) => !el.hasAttribute("data-rh") && !el.hasAttribute("data-react-helmet"));

    const parents = stale.map((el) => ({ el, next: el.nextSibling, parent: el.parentNode }));
    stale.forEach((el) => el.remove());

    return () => {
      parents.forEach(({ el, next, parent }) => parent?.insertBefore(el, next));
    };
  }, []);
}

export interface KnowledgeCrumb {
  name: string;
  path: string;
}

interface KnowledgePageShellProps {
  title: string;
  description: string;
  canonical: string;
  crumbs: KnowledgeCrumb[];
  noindex?: boolean;
  children: React.ReactNode;
}

/**
 * Shared frame for every public knowledge page: metadata, canonical, JSON-LD
 * breadcrumbs, and visible breadcrumbs that only ever link to published pages.
 */
export function KnowledgePageShell({
  title,
  description,
  canonical,
  crumbs,
  noindex = false,
  children,
}: KnowledgePageShellProps) {
  useSuppressStaticHeadTags();

  const schemaItems = [
    { name: "Home", url: SITE_ORIGIN },
    ...crumbs.map((c) => ({ name: c.name, url: `${SITE_ORIGIN}${c.path}` })),
  ];

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonical} />
        {noindex ? <meta name="robots" content="noindex, follow" /> : <meta name="robots" content="index, follow" />}
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={canonical} />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>
      {!noindex && <BreadcrumbSchema items={schemaItems} />}

      <Navbar />

      <main className="container mx-auto max-w-5xl px-4 py-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-primary">
            Home
          </Link>
          {crumbs.map((crumb, i) => (
            <span key={crumb.path} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              {i === crumbs.length - 1 ? (
                <span className="text-foreground">{crumb.name}</span>
              ) : (
                <Link to={crumb.path} className="hover:text-primary">
                  {crumb.name}
                </Link>
              )}
            </span>
          ))}
        </nav>

        {children}
      </main>

      <Footer />
    </div>
  );
}

export default KnowledgePageShell;
