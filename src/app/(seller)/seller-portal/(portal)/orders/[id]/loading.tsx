/** Skeleton in the shape of an order: header, next step, then the two columns. */
export default function SellerOrderLoading() {
  const bar = "animate-pulse rounded bg-line/70 motion-reduce:animate-none";
  return (
    <div className="space-y-6 p-4 sm:p-6" role="status" aria-label="Loading order">
      <div className="space-y-2">
        <div className={`h-3 w-16 ${bar}`} />
        <div className={`h-8 w-44 ${bar}`} />
        <div className={`h-5 w-64 max-w-full ${bar}`} />
      </div>
      <div className="space-y-3 rounded-card border border-line bg-surface p-4">
        <div className={`h-4 w-24 ${bar}`} />
        <div className={`h-11 w-40 ${bar}`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-3 rounded-card border border-line bg-surface p-4 lg:order-2">
          <div className={`h-4 w-24 ${bar}`} />
          <div className={`h-3.5 w-40 ${bar}`} />
          <div className={`h-3.5 w-56 max-w-full ${bar}`} />
          <div className={`h-3.5 w-48 max-w-full ${bar}`} />
        </div>
        <div className="divide-y divide-line rounded-card border border-line bg-surface lg:order-1">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 p-4">
              <div className={`h-12 w-12 shrink-0 rounded-[10px] ${bar}`} />
              <div className="flex-1 space-y-2">
                <div className={`h-3.5 w-2/3 ${bar}`} />
                <div className={`h-3 w-1/4 ${bar}`} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
