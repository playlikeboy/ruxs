import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Shown while store pages load: chip and age rows, then the product grid. */
export default function StoreLoading() {
  return (
    <div className="space-y-4 pt-6">
      <div className="h-8 w-1/2 rounded-full bg-kids-ink/[0.06]" aria-hidden="true" />
      <div className="h-11 rounded-control bg-kids-ink/[0.06]" aria-hidden="true" />
      <SkeletonList variant="grid" count={4} tone="kids" label="Loading the store" />
    </div>
  );
}
