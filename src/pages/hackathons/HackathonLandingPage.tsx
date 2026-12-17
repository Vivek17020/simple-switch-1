import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, ArrowRight, MapPin, Tag } from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { HackathonCard } from "@/components/hackathons/HackathonCard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isHackathonConcluded } from "@/lib/hackathon-utils";
import {
  getHackathonCityFacets,
  getHackathonThemeFacets,
  isIndexableHackathonFacet,
  slugifyHackathonFacet,
} from "@/lib/hackathon-taxonomy";
import { fetchHackathonsByCity, fetchHackathonsByThemeSlug } from "@/services/hackathons-api";

const SITE = "https://www.thebulletinbriefs.in";

function labelFromSlug(slug: string): string {
  return slug.split("-").filter(Boolean).map((part) => part[0]?.toUpperCase() + part.slice(1)).join(" ");
}

export default function HackathonLandingPage() {
  const { citySlug, themeSlug } = useParams<{ citySlug?: string; themeSlug?: string }>();
  const isCityPage = Boolean(citySlug);
  const requestedSlug = citySlug || themeSlug || "";
  const { data: events = [], isLoading, error } = useQuery({
    queryKey: ["hackathons", "facet", isCityPage ? "city" : "theme", requestedSlug],
    queryFn: () => citySlug
      ? fetchHackathonsByCity(citySlug)
      : themeSlug
        ? fetchHackathonsByThemeSlug(themeSlug)
        : Promise.resolve([]),
    enabled: Boolean(requestedSlug),
    staleTime: 60_000,
  });

  const currentEvents = useMemo(() => events.filter((event) => !isHackathonConcluded(event)), [events]);
  const facetName = useMemo(() => {
    if (citySlug) return events.find((event) => event.city_slug === citySlug)?.city || labelFromSlug(citySlug);
    if (themeSlug) {
      const theme = events.flatMap((event) => event.tech_themes).find((item) => slugifyHackathonFacet(item) === themeSlug);
      return theme || labelFromSlug(themeSlug);
    }
    return "Hackathons";
  }, [citySlug, events, themeSlug]);
  const indexable = isIndexableHackathonFacet(currentEvents.length);
  const pageTitle = isCityPage
    ? `Hackathons in ${facetName} | Hackathon Radar`
    : `${facetName} Hackathons in India | Hackathon Radar`;
  const description = isCityPage
    ? `Find current, verified hackathons in ${facetName}, with event dates, registration details and official links.`
    : `Explore current, verified ${facetName} hackathons in India, with event dates, registration details and official links.`;
  const canonical = isCityPage
    ? `${SITE}/hackathons/in/${citySlug}`
    : `${SITE}/hackathons/theme/${themeSlug}`;
  const schema = useMemo(() => {
    if (!indexable) return null;
    return {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: pageTitle,
      description,
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: currentEvents.length,
        itemListElement: currentEvents.map((event, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": "WebPage",
            name: event.title,
            url: `${SITE}/hackathons/${event.slug}`,
          },
        })),
      },
    };
  }, [currentEvents, description, indexable, pageTitle]);
  const relatedFacets = useMemo(
    () => isCityPage ? getHackathonThemeFacets(currentEvents) : getHackathonCityFacets(currentEvents),
    [currentEvents, isCityPage],
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>{pageTitle}</title>
        <meta name="description" content={description} />
        <meta name="robots" content={indexable ? "index, follow" : "noindex, follow"} />
        <link rel="canonical" href={canonical} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary" />
        {schema && <script type="application/ld+json">{JSON.stringify(schema)}</script>}
      </Helmet>
      <Navbar />
      <main className="flex-1">
        <section className="border-b border-border bg-muted/20">
          <div className="container py-7 md:py-10">
            <Button asChild variant="ghost" className="mb-4 -ml-3">
              <Link to="/hackathons"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />All hackathons</Link>
            </Button>
            <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div className="max-w-3xl">
                <p className="mb-2 text-sm font-semibold uppercase text-primary">Hackathon Radar · TheBulletinBriefs</p>
                <h1 className="text-3xl font-bold leading-tight md:text-5xl">
                  {isCityPage ? `Hackathons in ${facetName}` : `${facetName} hackathons`}
                </h1>
                <p className="mt-3 max-w-2xl text-base text-muted-foreground">
                  {isCityPage
                    ? `Current verified hackathons in ${facetName}, with dates and official registration details.`
                    : `Current verified hackathons focused on ${facetName}, with dates and official registration details.`}
                </p>
              </div>
              <div className="flex items-baseline gap-2 border-l-2 border-primary pl-4">
                <span className="text-3xl font-bold tabular-nums">{isLoading ? "—" : currentEvents.length}</span>
                <span className="text-sm text-muted-foreground">current listings</span>
              </div>
            </div>
          </div>
        </section>

        <section className="container py-8 md:py-10" aria-label="Current hackathon listings">
          {error && (
            <Alert variant="destructive" className="mb-6">
              <AlertDescription>Hackathon listings could not be loaded. Please try again shortly.</AlertDescription>
            </Alert>
          )}

          {isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="overflow-hidden rounded-md border border-border">
                  <Skeleton className="aspect-[16/10] w-full rounded-none" />
                  <div className="space-y-3 p-4">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-6 w-4/5" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? null : currentEvents.length === 0 ? (
            <div className="border-y border-border py-14 text-center">
              <p className="text-sm font-semibold uppercase text-primary">Hackathon Radar</p>
              <h2 className="mt-2 text-2xl font-bold">No current listings here</h2>
              <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
                Listings appear when current dates and official registration details have been reviewed.
              </p>
              <Button asChild className="mt-5">
                <Link to="/hackathons">Browse all hackathons<ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" /></Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {currentEvents.map((event) => <HackathonCard key={event.id} event={event} />)}
            </div>
          )}

          {relatedFacets.length > 0 && (
            <section className="mt-10 border-t border-border pt-6" aria-label={isCityPage ? "Related themes" : "Related cities"}>
              <div className="mb-3 flex items-center gap-2">
                {isCityPage ? <Tag className="h-4 w-4 text-primary" aria-hidden="true" /> : <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />}
                <h2 className="text-lg font-semibold">{isCityPage ? "Explore themes" : "Explore cities"}</h2>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {relatedFacets.map((facet) => (
                  <Link
                    key={facet.slug}
                    to={isCityPage ? `/hackathons/theme/${facet.slug}` : `/hackathons/in/${facet.slug}`}
                    className="inline-flex items-center gap-2 border-b border-border py-2 text-sm font-medium hover:text-primary"
                  >
                    {facet.label}<span className="text-muted-foreground">{facet.count}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}