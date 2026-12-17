import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Globe2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchPublishedGlobalEvents } from "@/services/global-events-api";
import { formatGlobalEventDateTime } from "@/lib/global-events";
import { selectArticleTechEvents } from "@/lib/article-tech-events";

function formatEventFormat(value: string): string {
  return value.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

export function ArticleTechEventsPanel() {
  const { data } = useQuery({
    queryKey: ["global-events", "article-tech-panel"],
    queryFn: () => fetchPublishedGlobalEvents({ limit: 200 }),
    staleTime: 60_000,
  });
  const events = useMemo(() => selectArticleTechEvents(data ?? [], Date.now()), [data]);

  if (events.length === 0) return null;

  return (
    <section className="my-12 border-y border-border py-8" aria-labelledby="article-tech-events-title">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
            <Globe2 className="h-5 w-5 text-primary" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="article-tech-events-title" className="text-xl font-semibold leading-snug">
              Upcoming Global AI &amp; Tech Summits (2026–2027)
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Verified events from around the world</p>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/events">
            Browse events <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {events.map((event) => {
          const eventDate = formatGlobalEventDateTime(event.starts_at, event.timezone);
          return (
            <li key={event.id} className="min-w-0 rounded-md border border-border p-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{formatEventFormat(event.event_type)}</Badge>
                <Badge variant="outline">{event.is_international ? "International" : event.country_code}</Badge>
              </div>
              <h3 className="mt-3 text-base font-semibold leading-snug">
                <Link
                  to={`/events/${encodeURIComponent(event.slug)}`}
                  className="break-words transition-colors hover:text-primary"
                >
                  {event.title}
                </Link>
              </h3>
              {event.summary ? (
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{event.summary}</p>
              ) : null}
              {eventDate ? (
                <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <time dateTime={event.starts_at ?? undefined}>{eventDate}</time>
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}