import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <div className="min-h-dvh bg-app-surface">
      <div className="h-14 border-b border-line" aria-hidden="true" />
      <div className="space-y-8 px-4">
        <SkeletonList variant="detail" label="Loading store" />
        <SkeletonList variant="list" count={3} label="Loading menu" />
      </div>
    </div>
  );
}
