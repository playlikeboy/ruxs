import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Kids hub and class pages: a header-sized bar, then a rail and a short list. */
export default function KidsLoading() {
  return (
    <div className="space-y-8 pt-4">
      <div className="h-12 rounded-full bg-kids-ink/[0.06]" aria-hidden="true" />
      <SkeletonList variant="rail" count={3} tone="kids" label="Loading kids classes" />
      <SkeletonList variant="list" count={3} tone="kids" label="Loading" />
    </div>
  );
}
