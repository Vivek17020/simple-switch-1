import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { CalendarDays, ExternalLink, Globe2, MapPin, RotateCcw, Search } from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getGlobalEventCostStatus } from "@/lib/global-events";
import { GLOBAL_EVENT_TOPICS, getGlobalEventTopicCounts } from "@/lib/global-event-topics.js";
import { EventAlertBar } from "@/components/events/EventAlertBar";
import { SponsorEventCta } from "@/components/events/SponsorEventCta";
import {
  fetchActiveEventCities,
  fetchActiveEventCountries,
  fetchPublishedGlobalEvents,
} from "@/services/global-events-api";
import { GLOBAL_EVENT_TYPES } from "@/types/global-events";
import type { GlobalEvent, GlobalEventFormat, GlobalEventType } from "@/types/global-events";

const SITE = "https://www.thebulletinbriefs.in";
const TITLE = "Global Student & Tech Events | TheBulletinBriefs";
const DESCRIPTION = "Discover verified student and technology events worldwide, with filters for location, type, format, cost, and eligibility.";

type DiscoveryFilters = {
  search: string;
  countryCode: string;
  cityId: string;
  eventType: GlobalEventType | "all";
  format: GlobalEventFormat | "all";
  cost: "all" | "free" | "paid";
  eligibility: "all" | "international";
};

const DEFAULT_FILTERS: DiscoveryFilters = {
  search: "",
  countryCode: "all",
  cityId: "all",
  eventType: "all",
  format: "all",
  cost: "all",
  eligibility: "all",
};

const FORMATS: { label: string; value: GlobalEventFormat | "all" }[] = [
  { label: "All formats", value: "all" },
  { label: "Online", value: "online" },
  { label: "In person", value: "in_person" },
  { label: "Hybrid", value: "hybrid" },
];

function formatLabel(value: string): string {
  return value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatEventDate(value: string | null, timeZone: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  try {
    return new Intl.DateTimeFormat("en", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }
}

function formatCost(event: GlobalEvent): string {
  const status = getGlobalEventCostStatus(event);
  if (status === "free") return "Free";
  if (status === "unknown" || event.price_amount === null) return "Cost not listed";
  if (!event.currency_code) return `${event.price_amount} (currency not listed)`;

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: event.currency_code,
      maximumFractionDigits: 2,
    }).format(event.price_amount);
  } catch {
    return `${event.price_amount} ${event.currency_code}`;
  }
}

function EventCard({
  event,
  countryName,
  cityName,
}: {
  event: GlobalEvent;
  countryName: string | undefined;
  cityName: string | undefined;
}) {
  const location = event.format === "online"
    ? "Online"
    : [cityName, countryName ?? event.country_code].filter(Boolean).join(", ") || "Location not listed";
  const eventDate = formatEventDate(event.starts_at, event.timezone);
  const deadline = formatEventDate(event.registration_deadline, event.timezone);
  const eligibility = event.is_international
    ? "Open internationally"
    : event.eligibility || "Eligibility not listed";

  return (
    <article className="flex h-full flex-col rounded-md border border-border bg-card/60 p-5 transition-colors hover:border-primary/40">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{formatLabel(event.event_type)}</Badge>
        <Badge variant="outline">{formatLabel(event.format)}</Badge>
        {event.lifecycle_status === "cancelled" && <Badge variant="destructive">Cancelled</Badge>}
        {event.lifecycle_status === "postponed" && <Badge variant="outline">Postponed</Badge>}
        {event.lifecycle_status === "moved_online" && <Badge variant="outline">Moved online</Badge>}
      </div>

      <h2 className="mt-4 text-xl font-semibold leading-snug">
        <Link to={`/events/${encodeURIComponent(event.slug)}`} className="transition-colors hover:text-primary">
          {event.title}
        </Link>
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Organized by {event.organizer_name}</p>
      <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted-foreground">
        {event.summary || event.full_description || "Event details are available from the organizer."}
      </p>

      <dl className="mt-5 grid gap-3 border-t border-border pt-4 text-sm">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <dd>{location}</dd>
        </div>
        <div className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <dd>
            {eventDate ? `Starts ${eventDate}` : "Date not listed"}
            {deadline ? <span className="block text-muted-foreground">Registration closes {deadline}</span> : null}
          </dd>
        </div>
        <div className="flex items-start gap-2">
          <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <dd>{eligibility}</dd>
        </div>
        <div className="flex items-start gap-2">
          <span className="w-4 shrink-0 text-center font-semibold text-muted-foreground" aria-hidden="true">¤</span>
          <dd>{formatCost(event)}</dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-col gap-2 pt-5">
        <Button asChild className="w-full">
          <Link to={`/events/${encodeURIComponent(event.slug)}`}>
            View event details
          </Link>
        </Button>
        <Button asChild variant="outline" className="w-full">
          <a href={event.official_url} target="_blank" rel="noopener noreferrer">
            Official event details <ExternalLink className="ml-2 h-4 w-4" aria-hidden="true" />
          </a>
        </Button>
      </div>
    </article>
  );
}

export default function EventsHub() {
  const [filters, setFilters] = useState<DiscoveryFilters>(DEFAULT_FILTERS);
  const eventsQuery = useQuery({
    queryKey: ["global-events", "discovery"],
    queryFn: () => fetchPublishedGlobalEvents({ limit: 200 }),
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

  const events = eventsQuery.data ?? [];
  const countries = countriesQuery.data ?? [];
  const cities = citiesQuery.data ?? [];
  const countryNames = useMemo(() => new Map(countries.map((country) => [country.iso_code, country.name])), [countries]);
  const cityNames = useMemo(() => new Map(cities.map((city) => [city.id, city.city_name])), [cities]);
  const cityOptions = useMemo(
    () => cities.filter((city) => filters.countryCode === "all" || city.country_code === filters.countryCode),
    [cities, filters.countryCode],
  );

  const visibleEvents = useMemo(() => {
    const search = filters.search.trim().toLocaleLowerCase();
    return events.filter((event) => {
      if (filters.eventType !== "all" && event.event_type !== filters.eventType) return false;
      if (filters.format !== "all" && event.format !== filters.format) return false;
      if (filters.countryCode !== "all" && event.country_code !== filters.countryCode) return false;
      if (filters.cityId !== "all" && event.city_id !== filters.cityId) return false;
      if (filters.cost !== "all" && getGlobalEventCostStatus(event) !== filters.cost) return false;
      if (filters.eligibility === "international" && !event.is_international) return false;
      if (!search) return true;

      const searchableText = [
        event.title,
        event.organizer_name,
        event.summary,
        event.full_description,
        event.eligibility,
        event.country_code ? countryNames.get(event.country_code) : "",
        event.city_id ? cityNames.get(event.city_id) : "",
        formatLabel(event.event_type),
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return searchableText.includes(search);
    });
  }, [events, filters, countryNames, cityNames]);

  const hasActiveFilters = filters.search.trim().length > 0
    || filters.countryCode !== "all"
    || filters.cityId !== "all"
    || filters.eventType !== "all"
    || filters.format !== "all"
    || filters.cost !== "all"
    || filters.eligibility !== "all";

  const updateFilter = <K extends keyof DiscoveryFilters>(key: K, value: DiscoveryFilters[K]) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
  };

  const topicCounts = useMemo(() => getGlobalEventTopicCounts(events), [events]);
  const clearFilters = () => setFilters(DEFAULT_FILTERS);
  const isLoading = eventsQuery.isLoading || countriesQuery.isLoading || citiesQuery.isLoading;
  const hasError = eventsQuery.error || countriesQuery.error || citiesQuery.error;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <link rel="canonical" href={`${SITE}/events`} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>
      <Navbar />
      <main className="flex-1">
        <section className="border-b border-border bg-muted/20">
          <div className="container flex flex-col gap-6 py-9 md:flex-row md:items-end md:justify-between md:py-12">
            <div className="max-w-3xl">
              <p className="mb-3 text-sm font-semibold uppercase text-primary">Student &amp; technology opportunities</p>
              <h1 className="text-3xl font-bold leading-tight md:text-5xl">Global student &amp; tech events</h1>
              <p className="mt-3 max-w-2xl text-base text-muted-foreground md:text-lg">
                Find competitions, workshops, conferences, and more by place, format, cost, and eligibility.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3 border-l-2 border-primary pl-4">
              <span className="text-3xl font-bold tabular-nums">{eventsQuery.isLoading ? "—" : events.length}</span>
              <span className="max-w-24 text-sm text-muted-foreground">verified listings</span>
            </div>
          </div>
        </section>

        <nav aria-label="Browse events by topic" className="border-b border-border">
          <div className="container flex flex-wrap gap-2 py-4">
            {GLOBAL_EVENT_TOPICS.map((topic) => (
              <Link key={topic.slug} to={`/events/topic/${topic.slug}`} className="rounded-full border border-border px-3 py-1 text-sm transition-colors hover:border-primary hover:text-primary">
                {topic.label}{topicCounts[topic.slug] ? ` (${topicCounts[topic.slug]})` : ""}
              </Link>
            ))}
          </div>
        </nav>

        <section aria-label="Search and filter events" className="border-b border-border">
          <div className="container space-y-4 py-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative sm:col-span-2 lg:col-span-5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={filters.search}
                  onChange={(event) => updateFilter("search", event.target.value)}
                  placeholder="Search events, organizers, countries, cities"
                  aria-label="Search events"
                  className="h-11 pl-10"
                />
              </div>
              <Select
                value={filters.countryCode}
                onValueChange={(value) => setFilters((previous) => ({ ...previous, countryCode: value, cityId: "all" }))}
              >
                <SelectTrigger aria-label="Filter by country" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All countries</SelectItem>
                  {countries.map((country) => <SelectItem key={country.iso_code} value={country.iso_code}>{country.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filters.cityId} onValueChange={(value) => updateFilter("cityId", value)}>
                <SelectTrigger aria-label="Filter by city" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All cities</SelectItem>
                  {cityOptions.map((city) => <SelectItem key={city.id} value={city.id}>{city.city_name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filters.eventType} onValueChange={(value) => updateFilter("eventType", value as GlobalEventType | "all")}>
                <SelectTrigger aria-label="Filter by event type" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All event types</SelectItem>
                  {GLOBAL_EVENT_TYPES.map((type) => <SelectItem key={type} value={type}>{formatLabel(type)}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filters.format} onValueChange={(value) => updateFilter("format", value as GlobalEventFormat | "all")}>
                <SelectTrigger aria-label="Filter by format" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FORMATS.map((format) => <SelectItem key={format.value} value={format.value}>{format.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filters.cost} onValueChange={(value) => updateFilter("cost", value as DiscoveryFilters["cost"])}>
                <SelectTrigger aria-label="Filter by cost" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any cost</SelectItem>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filters.eligibility} onValueChange={(value) => updateFilter("eligibility", value as DiscoveryFilters["eligibility"])}>
                <SelectTrigger aria-label="Filter by eligibility" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All eligibility</SelectItem>
                  <SelectItem value="international">Open internationally</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {isLoading ? "Loading listings…" : `${visibleEvents.length} ${visibleEvents.length === 1 ? "event" : "events"}`}
              </p>
              {hasActiveFilters && (
                <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                  <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" /> Reset filters
                </Button>
              )}
            </div>
          </div>
        </section>

        {countries.length > 0 && (
          <nav className="container border-b border-border py-5" aria-label="Browse global events by country">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <h2 className="shrink-0 text-sm font-semibold">Browse by country</h2>
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {countries.map((country) => (
                  <li key={country.iso_code}>
                    <Link
                      to={`/events/${encodeURIComponent(country.slug)}`}
                      className="text-sm text-primary underline-offset-4 hover:underline"
                    >
                      {country.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        )}

        <section className="container py-8 md:py-10" aria-label="Global event listings">
          {hasError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>Event listings could not be loaded. Please try again.</span>
                <Button type="button" size="sm" variant="outline" onClick={() => void Promise.all([eventsQuery.refetch(), countriesQuery.refetch(), citiesQuery.refetch()])}>
                  Try again
                </Button>
              </AlertDescription>
            </Alert>
          ) : isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="space-y-4 rounded-md border border-border p-5">
                  <Skeleton className="h-5 w-2/5" />
                  <Skeleton className="h-7 w-4/5" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="border-y border-border py-14 text-center">
              <p className="text-sm font-semibold uppercase text-primary">Global events</p>
              <h2 className="mt-2 text-2xl font-bold">No verified global events listed yet</h2>
              <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
                Published events will appear here after their details and official links are verified.
              </p>
              <Button asChild variant="outline" className="mt-5">
                <a href="/hackathons">Browse India hackathons</a>
              </Button>
            </div>
          ) : visibleEvents.length === 0 ? (
            <div className="border-y border-border py-12 text-center">
              <h2 className="text-xl font-semibold">No events match these filters</h2>
              <p className="mt-2 text-muted-foreground">Try a different search or reset your filters.</p>
              <Button type="button" variant="outline" className="mt-4" onClick={clearFilters}>Reset filters</Button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visibleEvents.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  countryName={event.country_code ? countryNames.get(event.country_code) : undefined}
                  cityName={event.city_id ? cityNames.get(event.city_id) : undefined}
                />
              ))}
            </div>
          )}
        </section>
        <EventAlertBar interest="events:all" heading="Get new event alerts" />
        <div className="container"><SponsorEventCta /></div>
      </main>
      <Footer />
    </div>
  );
}