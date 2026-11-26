import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function ConsumerLoading() {
  return (
    <div className="space-y-8 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <div className="h-14 animate-pulse rounded-2xl bg-app-canvas motion-reduce:animate-none" aria-hidden="true" />
      <SkeletonList variant="rail" count={3} label="Loading" />
      <SkeletonList variant="list" count={3} label="Loading stores" />
    </div>
  );
}
