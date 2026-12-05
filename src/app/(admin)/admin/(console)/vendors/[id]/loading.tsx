/** Skeleton shaped like the vendor page: header, summary strip, tab row, two panels. */
export default function VendorLoading() {
  return (
    <div className="space-y-4 p-4 sm:space-y-5 sm:p-6" role="status" aria-label="Loading vendor">
      <div className="h-5 w-24 animate-pulse rounded bg-line motion-reduce:animate-none" />
      <div className="space-y-2">
        <div className="h-8 w-64 max-w-full animate-pulse rounded bg-line motion-reduce:animate-none" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-line/70 motion-reduce:animate-none" />
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-4 xl:grid-cols-7">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={"space-y-2 bg-surface p-3 sm:p-4" + (i === 7 ? " xl:hidden" : "")}>
            <div className="h-3 w-20 animate-pulse rounded bg-line/70 motion-reduce:animate-none" />
            <div className="h-6 w-14 animate-pulse rounded bg-line motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <div className="h-11 border-b border-line" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="h-72 animate-pulse rounded-card border border-line bg-surface motion-reduce:animate-none" />
        <div className="h-48 animate-pulse rounded-card border border-line bg-surface motion-reduce:animate-none" />
      </div>
      <span className="sr-only">Loading vendor…</span>
    </div>
  );
}
