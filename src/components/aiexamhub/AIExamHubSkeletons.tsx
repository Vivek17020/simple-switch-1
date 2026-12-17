export function SkeletonLines({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-4 animate-pulse rounded bg-aihub-line"
          style={{ width: `${100 - (i % 4) * 12}%` }}
        />
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border border-aihub-line bg-aihub-surface p-5">
          <div className="mb-4 h-4 w-24 animate-pulse rounded bg-aihub-line" />
          <SkeletonLines count={3} />
        </div>
      ))}
    </div>
  );
}

export default SkeletonCards;
