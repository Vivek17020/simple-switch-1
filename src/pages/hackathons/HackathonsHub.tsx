import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { ArrowRight, Search, SlidersHorizontal, X } from "lucide-react";
import { Navbar } from "@/components/public/navbar";
import { Footer } from "@/components/public/footer";
import { HackathonCard } from "@/components/hackathons/HackathonCard";
import { HackathonSubmitDialog } from "@/components/hackathons/HackathonSubmitDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { filterHackathons } from "@/lib/hackathon-utils";
import { fetchPublishedHackathons } from "@/services/hackathons-api";
import type { HackathonFilters } from "@/types/hackathons";

const SITE = "https://www.thebulletinbriefs.in";
const TITLE = "Hackathons in India | Hackathon Radar – TheBulletinBriefs";
const DESCRIPTION = "Find verified hackathons across India. Compare modes, cities, themes, prizes, team sizes and registration deadlines.";

const modeOptions: { label: string; value: NonNullable<HackathonFilters["mode"]> }[] = [
  { label: "All modes", value: "all" },
  { label: "Online", value: "online" },
  { label: "In person", value: "in_person" },
  { label: "Hybrid", value: "hybrid" },
];

const statusOptions: { label: string; value: NonNullable<HackathonFilters["status"]> }[] = [
  { label: "All events", value: "all" },
  { label: "Open", value: "open" },
  { label: "Closing soon", value: "closing" },
  { label: "Free entry", value: "free" },
];

export default function HackathonsHub() {
  const [filters, setFilters] = useState<HackathonFilters>({ mode: "all", status: "all" });
  const { data: events = [], isLoading, error } = useQuery({
    queryKey: ["hackathons", "published"],
    queryFn: () => fetchPublishedHackathons(),
    staleTime: 60_000,
  });

  const visibleEvents = useMemo(() => filterHackathons(events, filters), [events, filters]);
  const cities = useMemo(() => {
    const cityMap = new Map<string, string>();
    events.forEach((event) => {
      if (event.city && event.city_slug) cityMap.set(event.city_slug, event.city);
    });
    return [...cityMap.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [events]);
  const themes = useMemo(() => [...new Set(events.flatMap((event) => event.tech_themes))].sort(), [events]);
  const hasActiveFilters = Boolean(filters.q || filters.citySlug || filters.theme || filters.mode !== "all" || filters.status !== "all");

  const updateFilter = <K extends keyof HackathonFilters>(key: K, value: HackathonFilters[K]) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
  };

  const clearFilters = () => setFilters({ mode: "all", status: "all" });

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Helmet>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <link rel="canonical" href={`${SITE}/hackathons`} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>
      <Navbar />
      <main className="flex-1">
        <section className="border-b border-border bg-muted/20">
          <div className="container flex flex-col gap-5 py-8 md:flex-row md:items-end md:justify-between md:py-12">
            <div className="max-w-3xl">
              <p className="mb-3 text-sm font-semibold uppercase text-primary">TheBulletinBriefs · Student opportunities</p>
              <h1 className="text-3xl font-bold leading-tight md:text-5xl">Hackathons across India</h1>
              <p className="mt-3 max-w-2xl text-base text-muted-foreground md:text-lg">
                Find your next build challenge by deadline, city, mode, and tech theme.
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <HackathonSubmitDialog />
              <div className="flex shrink-0 items-baseline gap-2 border-l-2 border-primary pl-4">
                <span className="text-3xl font-bold tabular-nums">{isLoading ? "—" : events.length}</span>
                <span className="text-sm text-muted-foreground">verified listings</span>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Search and filter hackathons" className="border-b border-border">
          <div className="container space-y-4 py-5">
            <div className="grid gap-3 md:grid-cols-[minmax(240px,1fr)_220px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={filters.q ?? ""}
                  onChange={(event) => updateFilter("q", event.target.value)}
                  placeholder="Search events, organizers, cities, themes"
                  aria-label="Search hackathons"
                  className="h-11 pl-10"
                />
              </div>
              <Select value={filters.citySlug || "all"} onValueChange={(value) => updateFilter("citySlug", value === "all" ? undefined : value)}>
                <SelectTrigger aria-label="Filter by city" className="h-11">
                  <SelectValue placeholder="All cities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All cities</SelectItem>
                  {cities.map(([slug, city]) => <SelectItem key={slug} value={slug}>{city}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2" aria-label="Filter by mode">
                <SlidersHorizontal className="mr-1 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {modeOptions.map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    size="sm"
                    variant={filters.mode === option.value ? "default" : "outline"}
                    onClick={() => updateFilter("mode", option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
                <span className="mx-1 hidden h-6 border-l border-border sm:block" aria-hidden="true" />
                {statusOptions.map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    size="sm"
                    variant={filters.status === option.value ? "secondary" : "ghost"}
                    onClick={() => updateFilter("status", option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {isLoading ? "Loading listings…" : `${visibleEvents.length} ${visibleEvents.length === 1 ? "event" : "events"}`}
              </p>
            </div>

            {themes.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <span className="mr-1 text-sm text-muted-foreground">Tech themes</span>
                {themes.slice(0, 10).map((theme) => (
                  <Button
                    key={theme}
                    type="button"
                    size="sm"
                    variant={filters.theme === theme ? "default" : "outline"}
                    onClick={() => updateFilter("theme", filters.theme === theme ? undefined : theme)}
                  >
                    {theme}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="container py-8 md:py-10" aria-label="Hackathon listings">
          {error && (
            <Alert variant="destructive" className="mb-6">
              <AlertDescription>Hackathon listings could not be loaded. Please try again shortly.</AlertDescription>
            </Alert>
          )}

          {isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => (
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
          ) : error ? null : events.length === 0 ? (
            <div className="border-y border-border py-14 text-center">
              <p className="text-sm font-semibold uppercase text-primary">Hackathon Radar</p>
              <h2 className="mt-2 text-2xl font-bold">No verified events listed yet</h2>
              <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
                New listings will appear here after their details and official links have been reviewed.
              </p>
            </div>
          ) : visibleEvents.length === 0 ? (
            <div className="border-y border-border py-12 text-center">
              <h2 className="text-xl font-semibold">No events match these filters</h2>
              <p className="mt-2 text-muted-foreground">Try another city, theme, or search term.</p>
              {hasActiveFilters && (
                <Button type="button" variant="outline" className="mt-4" onClick={clearFilters}>
                  <X className="mr-2 h-4 w-4" aria-hidden="true" />
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visibleEvents.map((event) => <HackathonCard key={event.id} event={event} />)}
            </div>
          )}

          {!isLoading && events.length > 0 && (
            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
              <p className="text-sm text-muted-foreground">Every event links to its official registration source.</p>
              <a href="https://www.thebulletinbriefs.in/students" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
                More student resources <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}