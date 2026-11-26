import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Product page skeleton: photo, title and price, then the details rows. */
export default function StoreProductLoading() {
  return (
    <div className="space-y-6 pt-6" role="status" aria-busy="true" aria-label="Loading product">
      <span className="sr-only">Loading product</span>
      <div className="animate-pulse space-y-3 motion-reduce:animate-none" aria-hidden="true">
        <div className="aspect-square rounded-[20px] bg-kids-ink/[0.06]" />
        <div className="h-6 w-4/5 rounded bg-kids-ink/[0.06]" />
        <div className="h-6 w-28 rounded bg-kids-ink/[0.06]" />
      </div>
      <SkeletonList variant="list" count={3} tone="kids" label="Loading details" />
    </div>
  );
}
