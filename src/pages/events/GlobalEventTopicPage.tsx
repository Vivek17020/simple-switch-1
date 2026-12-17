import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EventAlertBar } from "@/components/events/EventAlertBar";
import { SponsorEventCta } from "@/components/events/SponsorEventCta";
import {
  GLOBAL_EVENT_TOPICS,
  MIN_INDEXABLE_EVENT_TOPIC_COUNT,
  filterGlobalEventsByTopic,
  getGlobalEventTopic,
} from "@/lib/global-event-topics.js";
import { fetchActiveEventCountries, fetchPublishedGlobalEvents } from "@/services/global-events-api";
import type { GlobalEvent } from "@/types/global-events";

const SITE = "https://www.thebulletinbriefs.in";

function formatLabel(value: string): string {
  return value.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function GlobalEventTopicPage() {
  const { topicSlug } = useParams<{ topicSlug: string }>();
  const topic = getGlobalEventTopic(topicSlug);
  const [format, setFormat] = useState("all");
  const [country, setCountry] = useState("all");

  const eventsQuery = useQuery({
    queryKey: ["global-events", "all", 200],
    queryFn: () => fetchPublishedGlobalEvents({ limit: 200 }),
    enabled: Boolean(topic),
    staleTime: 60_000,
  });
  const countriesQuery = useQuery({
    queryKey: ["global-event-countries", "active"],
    queryFn: fetchActiveEventCountries,
    staleTime: 5 * 60_000,
  });
  const countryNames = useMemo(
    () => new Map((countriesQuery.data ?? []).map((c) => [c.iso_code, c.name])),
    [countriesQuery.data],
  );

  const topicEvents: GlobalEvent[] = useMemo(() => {
    if (!topic) return [];
    return [...filterGlobalEventsByTopic(eventsQuery.data ?? [], topic.slug)].sort(
      (a, b) => Date.parse(a.starts_at || "") - Date.parse(b.starts_at || ""),
    );
  }, [eventsQuery.data, topic]);
  const countryOptions = useMemo(
    () => [...new Set(topicEvents.map((e) => e.country_code).filter(Boolean))] as string[],
    [topicEvents],
  );
  const visible = topicEvents.filter(
    (e) => (format === "all" || e.format === format) && (country === "all" || e.country_code === country),
  );

  if (!topic) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Helmet>
          <title>Topic not found | Global Events | TheBulletinBriefs</title>
          <meta name="robots" content="noindex, follow" />
        </Helmet>
        <Navbar />
        <main className="container max-w-3xl flex-1 py-16">
          <h1 className="text-3xl font-bold">Topic not found</h1>
          <p className="mt-3 text-muted-foreground">This event topic doesn't exist. Browse the full directory instead.</p>
          <Button asChild className="mt-6"><Link to="/events">Browse all events</Link></Button>
        </main>
        <Footer />
      </div>
    );
  }

  const canonical = `${SITE}/events/topic/${topic.slug}`;
  const thin = !eventsQuery.isLoading && topicEvents.length < MIN_INDEXABLE_EVENT_TOPIC_COUNT;
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE },
      { "@type": "ListItem", position: 2, name: "Events", item: `${SITE}/events` },
      { "@type": "ListItem", position: 3, name: topic.label, item: canonical },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>{`${topic.title} | TheBulletinBriefs`}</title>
        <meta name="description" content={topic.description} />
        <link rel="canonical" href={canonical} />
        {thin ? <meta name="robots" content="noindex, follow" /> : null}
        <meta property="og:title" content={topic.title} />
        <meta property="og:description" content={topic.description} />
        <meta property="og:type" content="website" />
        <script type="application/ld+json">{JSON.stringify(breadcrumb)}</script>
      </Helmet>
      <Navbar />
      <main className="flex-1">
        <section className="border-b border-border bg-muted/20">
          <div className="container py-9 md:py-12">
            <Link to="/events" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />All events
            </Link>
            <h1 className="mt-4 text-3xl font-bold leading-tight md:text-5xl">{topic.title}</h1>
            <p className="mt-3 max-w-2xl text-muted-foreground md:text-lg">{topic.description}</p>
          </div>
        </section>

        <nav aria-label="Other event topics" className="border-b border-border">
          <div className="container flex flex-wrap gap-2 py-4">
            {GLOBAL_EVENT_TOPICS.map((t) => (
              <Link
                key={t.slug}
                to={`/events/topic/${t.slug}`}
                aria-current={t.slug === topic.slug ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-sm transition-colors ${t.slug === topic.slug ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary hover:text-primary"}`}
              >
                {t.label}
              </Link>
            ))}
          </div>
        </nav>

        <section className="container py-6" aria-label={`${topic.label} events`}>
          <div className="mb-5 flex flex-wrap gap-3">
            <Select value={format} onValueChange={setFormat}>
              <SelectTrigger className="w-44" aria-label="Format"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All formats</SelectItem>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="in_person">In person</SelectItem>
                <SelectItem value="hybrid">Hybrid</SelectItem>
              </SelectContent>
            </Select>
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger className="w-52" aria-label="Country"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All countries</SelectItem>
                {countryOptions.map((code) => (
                  <SelectItem key={code} value={code}>{countryNames.get(code) ?? code}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {eventsQuery.isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 w-full" />)}
            </div>
          ) : eventsQuery.error ? (
            <p className="text-muted-foreground">Events couldn't be loaded right now. Please try again shortly.</p>
          ) : visible.length === 0 ? (
            <p className="text-muted-foreground">No upcoming {topic.label} events match these filters yet.</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((event) => {
                const date = formatDate(event.starts_at);
                const place = event.format === "online" ? "Online" : countryNames.get(event.country_code ?? "") ?? event.country_code ?? "Location not listed";
                return (
                  <article key={event.id} className="flex flex-col rounded-md border border-border bg-card/60 p-5">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary">{formatLabel(event.event_type)}</Badge>
                      <Badge variant="outline">{formatLabel(event.format)}</Badge>
                    </div>
                    <h2 className="mt-4 text-xl font-semibold leading-snug">
                      <Link to={`/events/${encodeURIComponent(event.slug)}`} className="hover:text-primary">{event.title}</Link>
                    </h2>
                    <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{event.summary || event.full_description}</p>
                    <div className="mt-4 space-y-2 text-sm">
                      <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-muted-foreground" aria-hidden="true" />{place}</p>
                      <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />{date ? `Starts ${date}` : "Date not listed"}</p>
                    </div>
                    <Button asChild className="mt-auto w-full pt-0"><Link to={`/events/${encodeURIComponent(event.slug)}`} className="mt-5">View event details</Link></Button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <EventAlertBar interest={`topic:${topic.slug}`} heading={`Get ${topic.label} event alerts`} />
        <div className="container"><SponsorEventCta /></div>
      </main>
      <Footer />
    </div>
  );
}
