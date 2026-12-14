import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchActiveEventCities, fetchPublishedGlobalEvents } from "@/services/global-events-api";
import { EventAlertBar } from "@/components/events/EventAlertBar";
import type { EventCountry, GlobalEvent } from "@/types/global-events";

const SITE = "https://www.thebulletinbriefs.in";

function formatLabel(value: string): string {
  return value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function isUpcoming(event: GlobalEvent, now: number): boolean {
  const end = Date.parse(event.ends_at || event.starts_at || "");
  return Number.isNaN(end) || end >= now;
}

function formatDate(value: string | null, timeZone: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("en", {
      dateStyle: "medium",
      timeZone: timeZone || "UTC",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(date);
  }
}

function EventList({ events, countryName }: { events: GlobalEvent[]; countryName: string }) {
  if (events.length === 0) {
    return (
      <div className="border-y border-border py-12">
        <h2 className="text-xl font-semibold">No upcoming events listed</h2>
        <p className="mt-2 text-muted-foreground">New verified listings will appear here when available.</p>
      </div>
    );
  }

  return (
    <ol className="divide-y divide-border border-y border-border">
      {events.map((event) => {
        const eventDate = formatDate(event.starts_at, event.timezone);
        return (
          <li key={event.id} className="py-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{formatLabel(event.event_type)}</Badge>
              <Badge variant="outline">{formatLabel(event.format)}</Badge>
              {event.is_international ? <Badge variant="outline">Open internationally</Badge> : null}
            </div>
            <h2 className="mt-3 text-xl font-semibold leading-snug">
              <Link to={`/events/${encodeURIComponent(event.slug)}`} className="transition-colors hover:text-primary">
                {event.title}
              </Link>
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Organized by {event.organizer_name}</p>
            {event.summary || event.full_description ? (
              <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
                {event.summary || event.full_description}
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {eventDate ? (
                <span className="inline-flex items-center gap-2">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  <time dateTime={event.starts_at ?? undefined}>{eventDate}</time>
                </span>
              ) : null}
              {event.format !== "online" ? (
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {countryName}
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function GlobalEventLocationPage({ country, citySlug }: { country: EventCountry; citySlug?: string }) {
  const citiesQuery = useQuery({
    queryKey: ["global-event-cities", "active", country.iso_code],
    queryFn: () => fetchActiveEventCities(country.iso_code),
    staleTime: 5 * 60_000,
  });
  const cities = citiesQuery.data ?? [];
  const city = useMemo(
    () => (citySlug ? cities.find((item) => item.city_slug === citySlug) ?? null : null),
    [cities, citySlug],
  );
  const locationIsValid = !citySlug || Boolean(city);
  const eventsQuery = useQuery({
    queryKey: ["global-events", "location", country.iso_code, city?.id],
    queryFn: () => fetchPublishedGlobalEvents({
      countryCode: country.iso_code,
      ...(city ? { cityId: city.id } : {}),
      limit: 200,
    }),
    enabled: locationIsValid && (!citySlug || Boolean(city)),
    staleTime: 60_000,
  });

  const now = Date.now();
  const upcomingEvents = useMemo(
    () => (eventsQuery.data ?? []).filter((event) => isUpcoming(event, now)),
    [eventsQuery.data, now],
  );
  const availableCities = useMemo(() => {
    if (city) return [];
    const cityIds = new Set(upcomingEvents.map((event) => event.city_id).filter(Boolean));
    return cities.filter((item) => cityIds.has(item.id));
  }, [cities, city, upcomingEvents]);

  const locationName = city?.city_name ?? country.name;
  const title = city
    ? `Upcoming Events in ${city.city_name}, ${country.name} | TheBulletinBriefs`
    : `Upcoming Student & Tech Events in ${country.name} | TheBulletinBriefs`;
  const description = city
    ? `Find upcoming verified student and technology events in ${city.city_name}, ${country.name}. Browse conferences, workshops, competitions, and hackathons.`
    : `Find upcoming verified student and technology events across ${country.name}. Browse conferences, workshops, competitions, and hackathons.`;
  const canonicalUrl = city
    ? `${SITE}/events/${encodeURIComponent(country.slug)}/${encodeURIComponent(city.city_slug)}`
    : `${SITE}/events/${encodeURIComponent(country.slug)}`;
  const breadcrumbSchema = useMemo(() => {
    const items = [
      { name: "Global events", url: `${SITE}/events` },
      { name: country.name, url: `${SITE}/events/${encodeURIComponent(country.slug)}` },
      ...(city ? [{ name: city.city_name, url: canonicalUrl }] : []),
    ];
    return {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: item.url,
      })),
    };
  }, [canonicalUrl, city, country.name, country.slug]);
  const noindex = !eventsQuery.isLoading && !eventsQuery.error && upcomingEvents.length === 0;
  const pageNotFound = !citiesQuery.isLoading && !citiesQuery.error && !locationIsValid;
  const hasError = Boolean(citiesQuery.error || eventsQuery.error);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>{pageNotFound ? "Location unavailable | Global Events | TheBulletinBriefs" : title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        {noindex || pageNotFound || hasError ? <meta name="robots" content="noindex, follow" /> : null}
        {!pageNotFound && !hasError && <script type="application/ld+json">{JSON.stringify(breadcrumbSchema)}</script>}
      </Helmet>
      <Navbar />
      <main className="container w-full max-w-5xl flex-1 py-8 md:py-12">
        <Button asChild variant="ghost" className="mb-6 -ml-3">
          <Link to={city ? `/events/${encodeURIComponent(country.slug)}` : "/events"}>
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            {city ? country.name : "All events"}
          </Link>
        </Button>

        {citiesQuery.isLoading || (!pageNotFound && eventsQuery.isLoading) ? (
          <div className="space-y-5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-6 w-full max-w-2xl" />
            <Skeleton className="mt-10 h-48 w-full" />
          </div>
        ) : pageNotFound ? (
          <section className="border-y border-border py-12">
            <h1 className="text-3xl font-bold">Location unavailable</h1>
            <p className="mt-3 text-muted-foreground">This city is not in the active event directory.</p>
          </section>
        ) : hasError ? (
          <section className="border-y border-border py-12">
            <h1 className="text-3xl font-bold">Events could not be loaded</h1>
            <p className="mt-3 text-muted-foreground">Please try again shortly.</p>
          </section>
        ) : (
          <>
            <header className="border-b border-border pb-7">
              <p className="mb-3 text-sm font-semibold uppercase text-primary">Global student &amp; technology events</p>
              <h1 className="max-w-4xl text-3xl font-bold leading-tight md:text-5xl">
                Upcoming events in {locationName}{city ? `, ${country.name}` : ""}
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">
                Verified conferences, workshops, competitions, and student opportunities. Listings are shown while they are upcoming.
              </p>
              <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">
                {upcomingEvents.length} {upcomingEvents.length === 1 ? "verified listing" : "verified listings"}
              </p>
            </header>

            {!city && availableCities.length > 0 ? (
              <nav aria-label={`Cities in ${country.name}`} className="border-b border-border py-6">
                <h2 className="text-sm font-semibold">Browse cities</h2>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  {availableCities.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={`/events/${encodeURIComponent(country.slug)}/${encodeURIComponent(item.city_slug)}`}
                        className="text-sm text-primary underline-offset-4 hover:underline"
                      >
                        {item.city_name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}

            <section aria-label={`Upcoming events in ${locationName}`} className="pt-6">
              <EventList events={upcomingEvents} countryName={country.name} />
            </section>
            <div className="pt-8">
              <EventAlertBar interest={`location:${country.iso_code}${city ? `:${city.city_slug}` : ""}`} heading={`Get event alerts for ${locationName}`} />
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}