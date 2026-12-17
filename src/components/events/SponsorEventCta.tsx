import { ArrowUpRight, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";

const CONTACT_EMAIL = "contact@thebulletinbriefs.in";

export function SponsorEventCta({ eventTitle }: { eventTitle?: string }) {
  const subject = eventTitle
    ? `Event feature or sponsorship inquiry: ${eventTitle}`
    : "Global event feature or sponsorship inquiry";
  const body = eventTitle ? `Event page: ${eventTitle}\n\n` : "Event name:\nOfficial event link:\n\n";
  const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <section className="border-y border-border py-6" aria-label="Promote an event">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Feature or sponsor an event</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Contact the team to discuss an event listing. Placement and terms are confirmed individually.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <a href={mailto}>
            <Mail className="mr-2 h-4 w-4" aria-hidden="true" />Contact the team
            <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </a>
        </Button>
      </div>
    </section>
  );
}