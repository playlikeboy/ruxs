/** Placeholder while a section's query runs. Sized like the charts so the page does not jump. */
export function SectionSkeleton({ rows = 2, label = "Loading analytics" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-6">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="rounded-card border border-line bg-surface p-4">
          <div className="h-4 w-40 animate-pulse rounded bg-line motion-reduce:animate-none" />
          <div className="mt-4 h-48 animate-pulse rounded-control bg-line/60 motion-reduce:animate-none" />
        </div>
      ))}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function KpiSkeleton() {
  return (
    <div role="status" aria-label="Loading figures" className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="bg-surface px-4 py-3.5">
          <div className="h-3 w-20 animate-pulse rounded bg-line motion-reduce:animate-none" />
          <div className="mt-2 h-7 w-24 animate-pulse rounded bg-line/70 motion-reduce:animate-none" />
          <div className="mt-2 h-3 w-28 animate-pulse rounded bg-line/50 motion-reduce:animate-none" />
        </div>
      ))}
      <span className="sr-only">Loading figures…</span>
    </div>
  );
}
