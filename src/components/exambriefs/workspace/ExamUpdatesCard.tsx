import { Bell } from "lucide-react";
import { useMyExamUpdates } from "@/hooks/use-exam-workspace";

export function ExamUpdatesCard({ examIds, primaryExamName }: { examIds: string[]; primaryExamName?: string | null }) {
  const { data: updates = [], isLoading } = useMyExamUpdates(examIds);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <Bell className="h-4 w-4 text-emerald-600" aria-hidden="true" /> {primaryExamName ? `Because you're preparing for ${primaryExamName}` : "Updates for your exams"}
      </h2>

      {isLoading ? (
        <div className="mt-3 h-20 animate-pulse rounded bg-slate-100" />
      ) : updates.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">
          No notifications linked to your exams yet. Results, admit cards and notifications show up here.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {updates.map((u) => (
            <li key={u.id} className="rounded-lg border border-slate-200 px-3 py-2">
              <a href={`/article/${u.slug}`} className="text-sm font-medium text-slate-900 hover:text-emerald-700">
                {u.title}
              </a>
              <p className="mt-0.5 text-xs text-slate-500">
                {u.content_type.replace(/_/g, " ")}
                {u.published_at ? ` · ${new Date(u.published_at).toLocaleDateString()}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default ExamUpdatesCard;
