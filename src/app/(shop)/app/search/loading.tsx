import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <div className="min-h-dvh bg-app-surface">
      <div className="h-14 border-b border-line" aria-hidden="true" />
      <div className="space-y-4 px-4 pt-4">
        <div className="h-12 animate-pulse rounded-ui-control bg-sunken motion-reduce:animate-none" aria-hidden="true" />
        <SkeletonList variant="rows" count={4} label="Loading stores" />
      </div>
    </div>
  );
}
