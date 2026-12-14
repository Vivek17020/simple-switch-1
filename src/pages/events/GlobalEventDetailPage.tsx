import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Globe2,
  MapPin,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  buildGlobalEventJsonLd,
  formatGlobalEventDateTime,
  formatGlobalEventPrice,
} from "@/lib/global-events";
import {
  fetchActiveEventCities,
  fetchActiveEventCountries,
  fetchPublishedGlobalEventBySlug,
} from "@/services/global-events-api";
import type { GlobalEvent } from "@/types/global-events";
import { EventCalendarExport } from "@/components/events/EventCalendarExport";
import { SponsorEventCta } from "@/components/events/SponsorEventCta";

const SITE = "https://www.thebulletinbriefs.in";

function formatLabel(value: string): string {
  return value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getSafeOfficialUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function getEventLocation(event: GlobalEvent, cityName?: string, countryName?: string): string {
  if (event.format === "online") return "Online";
  return [cityName, countryName ?? event.country_code].filter(Boolean).join(", ") || "Location not listed";
}

function EventLoading() {
  return (
    <main className="container min-h-[60vh] max-w-5xl py-10">
      <Skeleton className="mb-8 h-8 w-36" />
      <Skeleton className="mb-4 h-6 w-40" />
      <Skeleton className="mb-3 h-12 w-4/5" />
      <Skeleton className="mb-10 h-5 w-2/5" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,0.8fr)]">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    </main>
  );
}

function DateTimeFact({
  label,
  value,
  eventTimeZone,
  visitorTimeZone,
}: {
  label: string;
  value: string | null;
  eventTimeZone: string;
  visitorTimeZone: string;
}) {
  const eventTime = formatGlobalEventDateTime(value, eventTimeZone);
  const visitorTime = eventTimeZone === visitorTimeZone
    ? null
    : formatGlobalEventDateTime(value, visitorTimeZone);
  if (!eventTime || !value) return null;

  return (
    <div className="space-y-1">
      <dt className="flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarDays className="h-4 w-4" aria-hidden="true" />
        {label}
      </dt>
      <dd className="font-medium">
        <time dateTime={value}>{eventTime}</time>
      </dd>
      <dd className="text-sm text-muted-foreground">Event time · {eventTimeZone}</dd>
      {visitorTime ? <dd className="text-sm text-muted-foreground">Your time · {visitorTimeZone}: {visitorTime}</dd> : null}
    </div>
  );
}

function EventNotFound({ loadError }: { loadError: boolean }) {
  return (
    <main className="container min-h-[60vh] max-w-3xl py-12">
      <Button asChild variant="ghost" className="mb-8 -ml-3">
        <Link to="/events"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Back to events</Link>
      </Button>
      <Alert variant={loadError ? "destructive" : "default"}>
        <AlertDescription>
          {loadError
            ? "This event could not be loaded right now. Please try again shortly."
            : "This event is unavailable. It may have been removed or is no longer published."}
        </AlertDescription>
      </Alert>
    </main>
  );
}

export default function GlobalEventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const eventQuery = useQuery({
    queryKey: ["global-event", slug],
    queryFn: () => {
      if (!slug) throw new Error("Missing event slug");
      return fetchPublishedGlobalEventBySlug(slug);
    },
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
  const countriesQuery = useQuery({
    queryKey: ["global-event-countries", "active"],
    queryFn: fetchActiveEventCountries,
    staleTime: 5 * 60_000,
  });
  const citiesQuery = useQuery({
    queryKey: ["global-event-cities", "active"],
    queryFn: () => fetchActiveEventCities(),
    staleTime: 5 * 60_000,
  });

  const event = eventQuery.data ?? null;
  const countryName = useMemo(() => {
    if (!event?.country_code) return undefined;
    return countriesQuery.data?.find((country) => country.iso_code === event.country_code)?.name;
  }, [countriesQuery.data, event?.country_code]);
  const city = useMemo(
    () => citiesQuery.data?.find((item) => item.id === event?.city_id),
    [citiesQuery.data, event?.city_id],
  );
  const visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  if (eventQuery.isLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Navbar />
        <EventLoading />
        <Footer />
      </div>
    );
  }

  if (eventQuery.error || !event) {
    const title = eventQuery.error ? "Event unavailable" : "Event not found";
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Helmet><title>{title} | Global Events | TheBulletinBriefs</title></Helmet>
        <Navbar />
        <EventNotFound loadError={Boolean(eventQuery.error)} />
        <Footer />
      </div>
    );
  }

  const canonicalUrl = `${SITE}/events/${encodeURIComponent(event.slug)}`;
  const description = (event.summary || event.full_description || `Verified event listing for ${event.title}.`)
    .replace(/\s+/g, " ")
    .slice(0, 160);
  const eventTimeZone = event.timezone?.trim() || "UTC";
  const officialUrl = getSafeOfficialUrl(event.official_url);
  const jsonLd = buildGlobalEventJsonLd(event, canonicalUrl, {
    cityName: city?.city_name,
    countryName,
  });
  const location = getEventLocation(event, city?.city_name, countryName);
  const lifecycleLabel = event.lifecycle_status === "scheduled"
    ? null
    : formatLabel(event.lifecycle_status);
  const listedPrice = formatGlobalEventPrice(event);
  const priceLabel = event.price_amount !== null && event.price_amount > 0 && event.currency_code
    ? `${listedPrice} (${event.currency_code})`
    : listedPrice;
  const verifiedAt = event.last_verified_at || event.verified_at;
  const verifiedDate = verifiedAt ? formatGlobalEventDateTime(verifiedAt, eventTimeZone) : null;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>{event.title} | Global Student &amp; Tech Events | TheBulletinBriefs</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={`${event.title} | TheBulletinBriefs`} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="event" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={`${event.title} | TheBulletinBriefs`} />
        <meta name="twitter:description" content={description} />
        {jsonLd ? (
          <script type="application/ld+json">{JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
        ) : null}
      </Helmet>
      <Navbar />
      <main className="flex-1">
        <section className="border-b border-border bg-muted/20">
          <div className="container max-w-5xl py-8 md:py-10">
            <Button asChild variant="ghost" className="mb-7 -ml-3">
              <Link to="/events"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />All events</Link>
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{formatLabel(event.event_type)}</Badge>
              <Badge variant="outline">{formatLabel(event.format)}</Badge>
              <Badge variant="outline" className="gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Verified listing
              </Badge>
              {lifecycleLabel ? <Badge variant={event.lifecycle_status === "cancelled" ? "destructive" : "outline"}>{lifecycleLabel}</Badge> : null}
            </div>
            <h1 className="mt-5 max-w-4xl break-words text-3xl font-bold leading-tight md:text-5xl">{event.title}</h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-muted-foreground">
              <span>Organized by</span>
              <span className="font-medium text-foreground">{event.organizer_name}</span>
              {event.is_international ? <span className="inline-flex items-center gap-1"><Globe2 className="h-4 w-4" aria-hidden="true" />Open internationally</span> : null}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              {officialUrl ? (
                <Button asChild size="lg">
                  <a href={officialUrl} target="_blank" rel="noopener noreferrer">
                    Visit official event page <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
                  </a>
                </Button>
              ) : null}
              {event.eligibility ? <span className="inline-flex items-center gap-2 border-l border-border px-3 text-sm text-muted-foreground"><Users className="h-4 w-4" aria-hidden="true" />{event.eligibility}</span> : null}
            </div>
          </div>
        </section>

        <div className="container grid max-w-5xl gap-10 py-8 md:py-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,0.8fr)]">
          <article className="min-w-0">
            <div className="mb-8 flex items-center gap-2 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{location}{event.venue_name ? ` · ${event.venue_name}` : ""}</span>
            </div>
            <h2 className="text-xl font-semibold">About this event</h2>
            {event.full_description || event.summary ? (
              <p className="mt-4 whitespace-pre-wrap break-words text-base leading-7 text-muted-foreground">
                {event.full_description || event.summary}
              </p>
            ) : (
              <p className="mt-4 text-base leading-7 text-muted-foreground">
                The organizer has not provided a longer description. Visit the official event page for details.
              </p>
            )}
            {event.eligible_country_codes.length > 0 ? (
              <section className="mt-9 border-t border-border pt-6" aria-labelledby="eligible-countries-heading">
                <h2 id="eligible-countries-heading" className="text-lg font-semibold">Eligible countries</h2>
                <p className="mt-2 text-sm text-muted-foreground">{event.eligible_country_codes.join(", ")}</p>
              </section>
            ) : null}
          </article>

          <aside className="space-y-7">
            <section aria-labelledby="event-details-heading">
              <h2 id="event-details-heading" className="text-lg font-semibold">Event details</h2>
              <dl className="mt-4 space-y-5 border-y border-border py-5">
                <DateTimeFact
                  label="Starts"
                  value={event.starts_at}
                  eventTimeZone={eventTimeZone}
                  visitorTimeZone={visitorTimeZone}
                />
                <DateTimeFact
                  label="Ends"
                  value={event.ends_at}
                  eventTimeZone={eventTimeZone}
                  visitorTimeZone={visitorTimeZone}
                />
                <DateTimeFact
                  label="Registration deadline"
                  value={event.registration_deadline}
                  eventTimeZone={eventTimeZone}
                  visitorTimeZone={visitorTimeZone}
                />
                <div className="space-y-1">
                  <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock3 className="h-4 w-4" aria-hidden="true" />Event timezone
                  </dt>
                  <dd className="font-medium">{eventTimeZone}</dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-sm text-muted-foreground">Organizer-listed price</dt>
                  <dd className="font-medium">{priceLabel}</dd>
                </div>
                {event.eligibility ? (
                  <div className="space-y-1">
                    <dt className="text-sm text-muted-foreground">Eligibility</dt>
                    <dd className="font-medium">{event.eligibility}</dd>
                  </div>
                ) : null}
              </dl>
            </section>

            <section className="rounded-md border border-border bg-card p-5" aria-label="Add to calendar">
              <EventCalendarExport event={{ ...event, cityName: city?.city_name, countryName }} canonicalUrl={canonicalUrl} />
            </section>

            <section className="rounded-md border border-border bg-card p-5" aria-labelledby="organizer-heading">
              <div className="flex items-center justify-between gap-3">
                <h2 id="organizer-heading" className="text-lg font-semibold">Organizer</h2>
                <Badge variant="outline" className="shrink-0 gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Verified event
                </Badge>
              </div>
              <p className="mt-3 break-words text-base font-medium">{event.organizer_name}</p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                This event listing has been verified. Confirm final requirements and registration details with the organizer.
              </p>
              {verifiedDate ? <p className="mt-3 text-xs text-muted-foreground">Last verified {verifiedDate}</p> : null}
              {officialUrl ? (
                <Button asChild variant="outline" className="mt-4 w-full">
                  <a href={officialUrl} target="_blank" rel="noopener noreferrer">
                    Organizer’s official page <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
                  </a>
                </Button>
              ) : null}
            </section>
          </aside>
        </div>
        <div className="container mt-10"><SponsorEventCta eventTitle={event.title} /></div>
      </main>
      <Footer />
    </div>
  );
}