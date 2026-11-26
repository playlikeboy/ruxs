import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Store orders skeleton: list rows (also covers the order detail page). */
export default function StoreOrdersLoading() {
  return (
    <div className="space-y-4 pt-6">
      <div className="h-[52px] rounded-control bg-kids-ink/[0.06]" aria-hidden="true" />
      <SkeletonList variant="list" count={3} tone="kids" label="Loading orders" />
    </div>
  );
}
