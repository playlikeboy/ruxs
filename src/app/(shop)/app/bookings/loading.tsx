import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <div className="space-y-4 px-4 pt-[calc(4.5rem+env(safe-area-inset-top))]">
      <SkeletonList variant="list" count={4} label="Loading bookings" />
    </div>
  );
}
