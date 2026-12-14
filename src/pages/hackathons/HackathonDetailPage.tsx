import { useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, ArrowUpRight, CalendarDays, MapPin, Trophy, Users } from "lucide-react";
import { format } from "date-fns";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { HackathonCard, formatHackathonDate, formatPrizePool, getHackathonPoster } from "@/components/hackathons/HackathonCard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isClosingSoon, isHackathonConcluded, isHackathonFree, isRegistrationOpen } from "@/lib/hackathon-utils";
import { fetchHackathonBySlug, fetchRelatedHackathons } from "@/services/hackathons-api";
import { buildHackathonEventJsonLd } from "@/lib/hackathon-schema";
import type { Hackathon } from "@/types/hackathons";

const SITE = "https://www.thebulletinbriefs.in";

function displayMode(mode: Hackathon["mode"]): string {
  if (mode === "in_person") return "In person";
  if (mode === "hybrid") return "Hybrid";
  return "Online";
}

function displayEligibility(event: Hackathon): string {
  if (event.eligibility_details) return event.eligibility_details;
  const labels: Record<string, string> = {
    students_only: "Students only",
    college_students: "College students",
    open_to_all: "Open to all",
    beginners: "Beginners welcome",
    other: "See official event details",
  };
  return labels[event.eligibility_type] ?? "See official event details";
}

function displayTeamSize(event: Hackathon): string {
  if (!event.team_size_min && !event.team_size_max) return "Not listed";
  if (event.team_size_min && event.team_size_max && event.team_size_min === event.team_size_max) {
    return `${event.team_size_min} participant${event.team_size_min === 1 ? "" : "s"}`;
  }
  if (event.team_size_min && event.team_size_max) return `${event.team_size_min}–${event.team_size_max} participants`;
  if (event.team_size_min) return `At least ${event.team_size_min} participants`;
  return `Up to ${event.team_size_max} participants`;
}


export default function HackathonDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: event, isLoading, error } = useQuery({
    queryKey: ["hackathon", slug],
    queryFn: () => fetchHackathonBySlug(slug || ""),
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
  const { data: related = [] } = useQuery({
    queryKey: ["related-hackathons", event?.id],
    queryFn: () => event ? fetchRelatedHackathons(event.id, event.city_slug, event.tech_themes) : Promise.resolve([]),
    enabled: Boolean(event),
  });

  const poster = event ? getHackathonPoster(event) : null;
  const schema = useMemo(() => event ? buildHackathonEventJsonLd(event, poster, `${SITE}/hackathons/${event.slug}`) : null, [event, poster]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Navbar />
        <main className="container flex-1 py-10">
          <Skeleton className="mb-6 h-8 w-32" />
          <Skeleton className="aspect-[16/8] w-full max-w-4xl" />
          <Skeleton className="mt-6 h-10 w-2/3" />
          <Skeleton className="mt-3 h-5 w-1/2" />
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Helmet>
          <title>Hackathon not found | TheBulletinBriefs</title>
          <meta name="robots" content="noindex, follow" />
        </Helmet>
        <Navbar />
        <main className="container flex flex-1 items-center justify-center py-16">
          <div className="max-w-lg text-center">
            <p className="text-sm font-semibold uppercase text-primary">Hackathon Radar</p>
            <h1 className="mt-2 text-3xl font-bold">This event isn’t listed</h1>
            <p className="mt-3 text-muted-foreground">It may have been removed or may not have been published yet.</p>
            <Button asChild className="mt-6">
              <Link to="/hackathons"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Browse hackathons</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const title = event.seo_title || `${event.title} | Hackathon Radar`;
  const description = (event.seo_description || event.short_description || event.tagline || `Dates, eligibility and official registration for ${event.title}.`).slice(0, 300);
  const eventStart = formatHackathonDate(event.event_start_date);
  const eventEnd = formatHackathonDate(event.event_end_date);
  const deadline = formatHackathonDate(event.registration_deadline);
  const prize = formatPrizePool(event.prize_pool_inr);
  const concluded = isHackathonConcluded(event);
  const statusLabel = event.event_status === "cancelled"
    ? "Cancelled"
    : concluded
      ? "Registration concluded"
      : isClosingSoon(event.registration_deadline)
        ? "Closing soon"
        : isRegistrationOpen(event)
          ? "Registration open"
          : "Registration status not listed";
  const eventDates = eventStart && eventEnd
    ? `${eventStart} – ${eventEnd}`
    : eventStart || (eventEnd ? `End date listed: ${eventEnd}` : "Not listed");

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={`${SITE}/hackathons/${event.slug}`} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="article" />
        <meta name="twitter:card" content="summary_large_image" />
        {schema && <script type="application/ld+json">{JSON.stringify(schema).replace(/</g, "\\u003c")}</script>}
      </Helmet>
      <Navbar />
      <main className="flex-1">
        <div className="container py-6 md:py-9">
          <Button asChild variant="ghost" className="mb-5 -ml-3">
            <Link to="/hackathons"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />All hackathons</Link>
          </Button>

          <div className="grid gap-7 lg:grid-cols-[minmax(0,1.3fr)_minmax(290px,0.7fr)] lg:items-start">
            <div className="min-w-0">
              {poster && (
                <img src={poster} alt={`${event.title} poster`} className="mb-6 aspect-[16/8] w-full rounded-md border border-border bg-muted object-contain" />
              )}
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge variant={concluded ? "secondary" : "default"}>{statusLabel}</Badge>
                <Badge variant="outline">{displayMode(event.mode)}</Badge>
                {event.is_verified && <Badge variant="outline">Verified listing</Badge>}
              </div>
              <p className="text-sm font-semibold text-primary">{event.organizer_name}</p>
              <h1 className="mt-2 text-3xl font-bold leading-tight md:text-4xl">{event.title}</h1>
              {event.tagline && <p className="mt-3 text-lg text-muted-foreground">{event.tagline}</p>}

              {concluded && (
                <Alert className="mt-6 border-warning/40 bg-warning/10">
                  <AlertDescription>
                    {event.event_status === "cancelled" ? "This hackathon has been cancelled." : "Registration or event dates have passed. Check the official page for any updates."}
                  </AlertDescription>
                </Alert>
              )}

              <section className="geo-summary mt-7 border-l-4 border-primary bg-muted/30 px-5 py-5" aria-labelledby="quick-facts-title">
                <p className="mb-3 text-xs font-semibold uppercase text-primary">Quick facts</p>
                <h2 id="quick-facts-title" className="mb-4 text-xl font-semibold">{event.title} at a glance</h2>
                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm text-muted-foreground">Mode &amp; location</dt>
                    <dd className="mt-1 font-medium">{displayMode(event.mode)}{event.city ? ` · ${[event.city, event.state].filter(Boolean).join(", ")}` : ""}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Registration deadline</dt>
                    <dd className="mt-1 font-medium">{deadline || "Not listed"}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Event dates</dt>
                    <dd className="mt-1 font-medium">{eventDates}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Eligibility</dt>
                    <dd className="mt-1 font-medium">{displayEligibility(event)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Team size</dt>
                    <dd className="mt-1 font-medium">{displayTeamSize(event)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Prize pool</dt>
                    <dd className="mt-1 font-medium">{prize || event.prize_description || "Not listed"}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Entry fee</dt>
                    <dd className="mt-1 font-medium">
                      {isHackathonFree(event) ? "Free entry" : event.entry_fee_inr !== null ? `₹${new Intl.NumberFormat("en-IN").format(event.entry_fee_inr)}` : "Not listed"}
                    </dd>
                  </div>
                </dl>
              </section>

              {event.full_description && (
                <section className="mt-8 border-t border-border pt-6">
                  <h2 className="text-2xl font-semibold">About this hackathon</h2>
                  <p className="mt-3 whitespace-pre-line leading-7 text-muted-foreground">{event.full_description}</p>
                </section>
              )}

              {(event.tech_themes.length > 0 || event.tech_stack.length > 0) && (
                <section className="mt-8 border-t border-border pt-6">
                  <h2 className="text-xl font-semibold">Themes &amp; technologies</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[...new Set([...event.tech_themes, ...event.tech_stack])].map((item) => <Badge key={item} variant="secondary">{item}</Badge>)}
                  </div>
                </section>
              )}

              {event.venue_name && (
                <section className="mt-8 border-t border-border pt-6">
                  <h2 className="text-xl font-semibold">Venue</h2>
                  <p className="mt-2 flex items-start gap-2 text-muted-foreground">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{event.venue_name}
                  </p>
                </section>
              )}
            </div>

            <aside className="lg:sticky lg:top-24">
              <div className="border-y border-border py-5 lg:border lg:rounded-md lg:px-5">
                <h2 className="text-lg font-semibold">Official event details</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Confirm current dates, eligibility, and registration requirements with the event organizer.
                </p>
                <Button asChild className="mt-5 w-full" size="lg">
                  <a href={event.official_url} target="_blank" rel="nofollow external noopener noreferrer">
                    Apply on official portal <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden="true" />
                  </a>
                </Button>
                <p className="mt-3 break-all text-xs text-muted-foreground">Listed by {event.source_platform || event.organizer_name}</p>
                {event.registration_deadline && (
                  <p className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-sm">
                    <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
                    Apply by {format(new Date(event.registration_deadline), "d MMM yyyy")}
                  </p>
                )}
                {event.team_size_min && event.team_size_max && (
                  <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <Users className="h-4 w-4" aria-hidden="true" />
                    {displayTeamSize(event)}
                  </p>
                )}
                {prize && (
                  <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <Trophy className="h-4 w-4" aria-hidden="true" />
                    {prize} prize pool
                  </p>
                )}
              </div>
            </aside>
          </div>

          {related.length > 0 && (
            <section className="mt-12 border-t border-border pt-8">
              <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase text-primary">Keep building</p>
                  <h2 className="mt-1 text-2xl font-bold">More open hackathons</h2>
                </div>
                <Button asChild variant="ghost" className="hidden sm:inline-flex">
                  <Link to="/hackathons">Browse all <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden="true" /></Link>
                </Button>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {related.map((item) => <HackathonCard key={item.id} event={item} />)}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}