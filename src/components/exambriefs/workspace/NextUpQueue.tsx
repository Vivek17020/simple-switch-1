import { Link } from "react-router-dom";
import { ListChecks } from "lucide-react";
import type { WorkspaceData } from "@/hooks/use-exam-workspace";
import { buildNextUp } from "@/lib/exam-next-up";
import { EmptyState } from "./EmptyState";

interface Props {
  data?: WorkspaceData;
  isLoading?: boolean;
}

export function NextUpQueue({ data, isLoading }: Props) {
  if (isLoading || !data) {
    return <div className="h-40 animate-pulse rounded-xl bg-slate-100" />;
  }

  const items = buildNextUp(data);

  return (
    <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <ListChecks className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Next up
      </h2>
      <p className="mt-1 text-sm text-slate-600">Ranked by what will move your score most today.</p>

      {items.length === 0 ? (
        <EmptyState
          className="mt-3"
          title="Nothing queued yet"
          description="Pick the exams you are preparing for and your next steps will appear here."
          actionLabel="Choose my exams"
          actionHref="/exambriefs"
        />
      ) : (
        <ol className="mt-3 space-y-2">
          {items.map((item, index) => {
            const Icon = item.icon;
            const inner = (
              <>
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    item.tone === "urgent" ? "bg-emerald-600 text-white" : "bg-emerald-100 text-emerald-700"
                  }`}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{item.title}</span>
                  <span className="block truncate text-xs text-slate-500">{item.detail}</span>
                </span>
                <span className="shrink-0 text-sm font-medium text-emerald-700">{item.cta}</span>
              </>
            );

            const classes =
              "flex items-center gap-3 rounded-lg border border-emerald-200 bg-white px-3 py-2.5 hover:border-emerald-400";

            return (
              <li key={item.id}>
                {item.href.startsWith("#") ? (
                  <a href={item.href} className={classes} aria-label={`${item.title} — priority ${index + 1}`}>
                    {inner}
                  </a>
                ) : (
                  <Link to={item.href} className={classes} aria-label={`${item.title} — priority ${index + 1}`}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export default NextUpQueue;
