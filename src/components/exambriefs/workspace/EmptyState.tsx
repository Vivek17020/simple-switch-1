import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";

interface Props {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  className?: string;
}

export function EmptyState({ title, description, actionLabel, actionHref, className = "" }: Props) {
  return (
    <div className={`rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center ${className}`}>
      <Sparkles className="mx-auto h-5 w-5 text-emerald-600" aria-hidden="true" />
      <p className="mt-2 text-sm font-medium text-slate-900">{title}</p>
      <p className="mt-1 text-xs text-slate-600">{description}</p>
      {actionLabel && actionHref && (
        <Link
          to={actionHref}
          className="mt-3 inline-block rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export default EmptyState;
