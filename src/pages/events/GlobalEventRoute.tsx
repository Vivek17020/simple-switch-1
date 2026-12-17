import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { useParams } from "react-router-dom";
import { Footer } from "@/components/public/footer";
import { Navbar } from "@/components/public/navbar";
import { Skeleton } from "@/components/ui/skeleton";
import GlobalEventDetailPage from "@/pages/events/GlobalEventDetailPage";
import { GlobalEventLocationPage } from "@/pages/events/GlobalEventLocationPage";
import { fetchActiveEventCountryBySlug } from "@/services/global-events-api";

function LocationLookupLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="container min-h-[60vh] max-w-5xl flex-1 space-y-5 py-12">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-6 w-full max-w-2xl" />
        <Skeleton className="mt-10 h-48 w-full" />
      </main>
      <Footer />
    </div>
  );
}

function UnknownLocation() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>Location unavailable | Global Events | TheBulletinBriefs</title>
        <meta name="robots" content="noindex, follow" />
      </Helmet>
      <Navbar />
      <main className="container min-h-[60vh] max-w-5xl flex-1 py-12">
        <h1 className="text-3xl font-bold">Location unavailable</h1>
        <p className="mt-3 text-muted-foreground">This country is not in the active event directory.</p>
      </main>
      <Footer />
    </div>
  );
}

export default function GlobalEventRoute() {
  const { slug, countrySlug, citySlug } = useParams<{
    slug?: string;
    countrySlug?: string;
    citySlug?: string;
  }>();
  const isCityRoute = Boolean(citySlug);
  const lookupSlug = countrySlug ?? slug ?? "";
  const countryQuery = useQuery({
    queryKey: ["global-event-country", "slug", lookupSlug],
    queryFn: () => fetchActiveEventCountryBySlug(lookupSlug),
    enabled: Boolean(lookupSlug),
    staleTime: 5 * 60_000,
  });

  if (countryQuery.isLoading) return <LocationLookupLoading />;
  if (isCityRoute) {
    if (countryQuery.error || !countryQuery.data) return <UnknownLocation />;
    return <GlobalEventLocationPage country={countryQuery.data} citySlug={citySlug} />;
  }

  if (countryQuery.data) return <GlobalEventLocationPage country={countryQuery.data} />;
  return <GlobalEventDetailPage />;
}