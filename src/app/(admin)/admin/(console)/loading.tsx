/** Skeleton for every admin console page while its server data loads. */
export default function AdminLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-5 p-4 sm:p-6">
      <div className="space-y-2">
        <div className="h-7 w-48 animate-pulse rounded-control bg-line/70 motion-reduce:animate-none" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-control bg-line/50 motion-reduce:animate-none" />
      </div>
      <div className="h-14 animate-pulse rounded-card bg-line/40 motion-reduce:animate-none" />
      <div className="space-y-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-card bg-line/40 motion-reduce:animate-none" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
