import { ExternalLink, Download, BookOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RESOURCE_TYPES, prettySubject } from "@/lib/school-classes";
import { SchoolResource, trackResourceClick } from "@/hooks/use-school-resources";

export function ResourceCard({ r }: { r: SchoolResource }) {
  const isAffiliate = !!r.affiliate_url && !r.file_url;
  const href = r.file_url || r.affiliate_url || undefined;
  const priceLabel = r.price_inr > 0 ? `₹${r.price_inr}` : "Free";

  return (
    <article className="rounded-lg border border-border bg-card p-5 flex flex-col hover:border-primary transition-colors">
      <div className="flex flex-wrap gap-2 mb-3">
        <Badge variant="secondary">{RESOURCE_TYPES[r.resource_type] ?? r.resource_type}</Badge>
        <Badge variant="outline">Class {r.class_level}</Badge>
        <Badge variant="outline">{prettySubject(r.subject)}</Badge>
      </div>
      {r.image_url && (
        <img src={r.image_url} alt={r.title} loading="lazy" className="w-full h-36 object-contain mb-3 rounded" />
      )}
      <h3 className="font-semibold mb-1">{r.title}</h3>
      {r.description && <p className="text-sm text-muted-foreground mb-4 line-clamp-3">{r.description}</p>}
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{priceLabel}</span>
        {href ? (
          <Button asChild size="sm">
            <a
              href={href}
              target="_blank"
              rel={isAffiliate ? "sponsored nofollow noopener" : "noopener"}
              onClick={() => trackResourceClick(r.id, r.file_url ? "download" : "click")}
            >
              {r.file_url ? <Download className="h-4 w-4 mr-1" /> : isAffiliate ? <ExternalLink className="h-4 w-4 mr-1" /> : <BookOpen className="h-4 w-4 mr-1" />}
              {r.file_url ? "Download" : r.resource_type === "coaching" ? "Book demo" : "View"}
            </a>
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">Coming soon</span>
        )}
      </div>
      {isAffiliate && (
        <p className="text-[11px] text-muted-foreground mt-3">
          Partner link{r.affiliate_partner ? ` (${r.affiliate_partner})` : ""} — we may earn a commission at no extra cost to you.
        </p>
      )}
    </article>
  );
}
