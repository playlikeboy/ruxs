import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Record-shaped placeholder: status card, facts, then the receipt. */
export default function Loading() {
  return (
    <ActivityScreen header={<ScreenHeader title="Session" back="/app/bookings" backLabel="Back to Sessions" />}>
      <div className="h-48 animate-pulse rounded-ui-card border border-line bg-surface motion-reduce:animate-none" aria-hidden="true" />
      <div className="h-32 animate-pulse rounded-ui-card bg-sunken motion-reduce:animate-none" aria-hidden="true" />
      <SkeletonList variant="list" count={2} label="Loading session" />
    </ActivityScreen>
  );
}
