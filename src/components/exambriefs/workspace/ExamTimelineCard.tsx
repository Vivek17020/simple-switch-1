import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { useMyExamTimeline } from "@/hooks/use-exam-workspace";

function daysAway(date: string | null): string {
  if (!date) return "";
  const diff = Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
  if (diff === 0) return "Today";
  if (diff > 0) return `in ${diff} day${diff === 1 ? "" : "s"}`;
  return `${Math.abs(diff)} day${Math.abs(diff) === 1 ? "" : "s"} ago`;
}

export function ExamTimelineCard({ examIds }: { examIds: string[] }) {
  const { data: items = [], isLoading } = useMyExamTimeline(examIds);
  const upcoming = items
    .filter((i) => !i.event_date || new Date(i.event_date).getTime() >= Date.now() - 86400000)
    .slice(0, 6);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <CalendarDays className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Your exam timeline
      </h2>

      {isLoading ? (
        <div className="mt-3 h-20 animate-pulse rounded bg-slate-100" />
      ) : upcoming.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">
          No dates published yet for your exams. Registration and admit card dates appear here as soon as they are out.
        </p>
      ) : (
        <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
          {upcoming.map((item) => (
            <li key={item.id} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900">{item.label}</p>
              <p className="text-xs text-slate-500">
                {item.exam_slug ? (
                  <Link to={`/exambriefs/${item.exam_slug}`} className="hover:underline">
                    {item.exam_name}
                  </Link>
                ) : (
                  item.exam_name
                )}
                {" · "}
                {item.date_text || (item.event_date ? new Date(item.event_date).toLocaleDateString() : "To be announced")}
                {item.event_date ? ` · ${daysAway(item.event_date)}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default ExamTimelineCard;
