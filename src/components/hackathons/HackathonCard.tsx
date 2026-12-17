import { ArrowUpRight, CalendarDays, MapPin, Trophy, Users } from "lucide-react";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isClosingSoon, isHackathonConcluded } from "@/lib/hackathon-utils";
import type { Hackathon } from "@/types/hackathons";

const posterPointers = import.meta.glob<{ url: string }>("/src/assets/hackathons/*.asset.json", {
  eager: true,
  import: "default",
});

export function getHackathonPoster(event: Hackathon): string | null {
  if (event.image_url) return event.image_url;
  const pointer = posterPointers[`/src/assets/hackathons/${event.slug}.asset.json`];
  return pointer?.url ?? null;
}

export function formatHackathonDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : format(date, "d MMM yyyy");
}

export function formatPrizePool(value: number | null): string | null {
  if (value === null) return null;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function availabilityLabel(event: Hackathon): string {
  if (isHackathonConcluded(event)) return "Concluded";
  if (isClosingSoon(event.registration_deadline)) return "Closing soon";
  if (event.registration_open === true) return "Registration open";
  if (event.registration_deadline) return "Registration open";
  return "Dates to be confirmed";
}

function modeLabel(mode: Hackathon["mode"]): string {
  if (mode === "in_person") return "In person";
  if (mode === "hybrid") return "Hybrid";
  return "Online";
}

export function HackathonCard({ event }: { event: Hackathon }) {
  const poster = getHackathonPoster(event);
  const eventEnd = formatHackathonDate(event.event_end_date);
  const deadline = formatHackathonDate(event.registration_deadline);
  const prize = formatPrizePool(event.prize_pool_inr);
  const teamSize = event.team_size_min && event.team_size_max
    ? event.team_size_min === event.team_size_max
      ? `${event.team_size_min} member${event.team_size_min === 1 ? "" : "s"}`
      : `${event.team_size_min}–${event.team_size_max} members`
    : null;

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-md border border-border bg-card transition-colors hover:border-primary/50">
      <Link to={`/hackathons/${event.slug}`} className="relative block aspect-[16/10] overflow-hidden bg-muted" aria-label={`View ${event.title}`}>
        {poster ? (
          <img src={poster} alt={`${event.title} poster`} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-lg font-semibold text-muted-foreground">{event.title}</div>
        )}
        <Badge className="absolute left-3 top-3 border border-border/70 bg-background/95 text-foreground shadow-sm">
          {availabilityLabel(event)}
        </Badge>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{event.organizer_name}</span>
          <span aria-hidden="true">·</span>
          <span>{modeLabel(event.mode)}</span>
        </div>
        <h2 className="mb-2 line-clamp-2 text-lg font-semibold leading-snug">
          <Link to={`/hackathons/${event.slug}`} className="transition-colors hover:text-primary">{event.title}</Link>
        </h2>
        <p className="mb-4 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
          {event.short_description || event.tagline || "Event details are available on the official portal."}
        </p>

        <div className="mt-auto space-y-2 border-t border-border pt-3 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            {event.city ? <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /> : <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span className="truncate">{event.city ? [event.city, event.state].filter(Boolean).join(", ") : eventEnd ? `Event ends ${eventEnd}` : "Event date not listed"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground">
            {deadline && (
              <span className="inline-flex items-center gap-2">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                Apply by {deadline}
              </span>
            )}
            {prize && (
              <span className="inline-flex items-center gap-2 font-medium text-foreground">
                <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
                {prize}
              </span>
            )}
            {teamSize && (
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4" aria-hidden="true" />
                {teamSize}
              </span>
            )}
          </div>
        </div>

        <Button asChild variant="outline" className="mt-4 w-full justify-between">
          <Link to={`/hackathons/${event.slug}`}>
            Event details
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </article>
  );
}