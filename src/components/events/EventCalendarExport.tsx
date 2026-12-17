import { CalendarDays, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildGoogleCalendarUrl, buildIcsCalendarContent, type CalendarEvent } from "@/lib/event-calendar";

export function EventCalendarExport({
  event,
  canonicalUrl,
}: {
  event: CalendarEvent;
  canonicalUrl: string;
}) {
  const googleCalendarUrl = buildGoogleCalendarUrl(event, canonicalUrl);
  const icsContent = buildIcsCalendarContent(event, canonicalUrl);
  if (!googleCalendarUrl || !icsContent) return null;

  const downloadIcs = () => {
    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `${event.id}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  };

  return (
    <div className="flex flex-wrap gap-2" aria-label="Add this event to your calendar">
      <Button asChild variant="outline" size="lg">
        <a href={googleCalendarUrl} target="_blank" rel="noopener noreferrer">
          <CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />Add to Google Calendar
        </a>
      </Button>
      <Button type="button" variant="outline" size="lg" onClick={downloadIcs}>
        <Download className="mr-2 h-4 w-4" aria-hidden="true" />Download .ics
      </Button>
    </div>
  );
}