import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Explore-shaped placeholder: brand row and search, a rail, then a list. */
export default function ConsumerLoading() {
  return (
    <div className="min-h-dvh bg-app-surface">
      <div className="space-y-3 px-4 pb-1 pt-[calc(0.75rem+env(safe-area-inset-top))]" aria-hidden="true">
        <div className="flex min-h-11 items-center justify-between">
          <div className="h-9 w-24 animate-pulse rounded-ui-control bg-sunken motion-reduce:animate-none" />
          <div className="h-9 w-32 animate-pulse rounded-full bg-sunken motion-reduce:animate-none" />
        </div>
        <div className="h-12 animate-pulse rounded-ui-control bg-sunken motion-reduce:animate-none" />
      </div>
      <div className="space-y-8 px-4 pt-4">
        <SkeletonList variant="rail" count={3} label="Loading" />
        <SkeletonList variant="list" count={3} label="Loading stores" />
      </div>
    </div>
  );
}
