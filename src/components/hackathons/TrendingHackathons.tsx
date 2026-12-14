import { ArrowRight, CalendarDays, MapPin, Trophy } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { fetchPublishedHackathons } from "@/services/hackathons-api";
import { formatHackathonDate, formatPrizePool } from "@/components/hackathons/HackathonCard";
import type { Hackathon } from "@/types/hackathons";

function modeLabel(mode: Hackathon["mode"]): string {
  if (mode === "in_person") return "In person";
  if (mode === "hybrid") return "Hybrid";
  return "Online";
}

export function TrendingHackathons() {
  const { data: events = [], isPending, isError } = useQuery({
    queryKey: ["hackathons", "cross-site-spotlight"],
    queryFn: () => fetchPublishedHackathons({ status: "open" }),
    staleTime: 5 * 60 * 1000,
  });

  const featuredEvents = events.slice(0, 3);
  if (isPending || isError || featuredEvents.length === 0) return null;

  return (
    <section
      aria-labelledby="open-hackathons-heading"
      data-ad-exclude="true"
      className="google-auto-ads-ignore my-8 border-y border-border bg-muted/30 py-7 md:my-10 md:py-9"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <p className="text-sm font-semibold text-primary mb-1">Hackathon Radar</p>
          <h2 id="open-hackathons-heading" className="text-2xl font-bold">
            Open hackathons for students
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Verified events with registration open now.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/hackathons">
            Browse all events
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {featuredEvents.map((event) => {
          const deadline = formatHackathonDate(event.registration_deadline);
          const prize = formatPrizePool(event.prize_pool_inr);

          return (
            <article key={event.id} className="min-w-0 rounded-md border border-border bg-background p-4">
              <p className="text-xs font-medium text-muted-foreground mb-2">
                {event.organizer_name} · {modeLabel(event.mode)}
              </p>
              <h3 className="font-semibold leading-snug line-clamp-2 min-h-12">
                <Link to={`/hackathons/${event.slug}`} className="hover:text-primary transition-colors">
                  {event.title}
                </Link>
              </h3>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {event.city || modeLabel(event.mode)}
                </span>
                {deadline && (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Apply by {deadline}
                  </span>
                )}
                {prize && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Trophy className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {prize}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}