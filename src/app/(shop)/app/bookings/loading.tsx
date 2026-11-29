import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <ActivityScreen header={<ScreenHeader title="Sessions" back="/app/account" backLabel="Back to Account" />}>
      <div className="h-[52px] animate-pulse rounded-ui-control bg-sunken motion-reduce:animate-none" aria-hidden="true" />
      <SkeletonList variant="list" count={4} label="Loading sessions" />
    </ActivityScreen>
  );
}
