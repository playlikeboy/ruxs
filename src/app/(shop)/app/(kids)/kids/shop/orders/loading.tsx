import { ActivityScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Store orders skeleton: the tabs, then list rows (also covers the order detail page). */
export default function StoreOrdersLoading() {
  return (
    <ActivityScreen
      header={<ScreenHeader title="Orders" back="/app/account" backLabel="Back to Account" />}
      tabs={<div className="h-[52px] animate-pulse rounded-ui-control bg-sunken motion-reduce:animate-none" aria-hidden="true" />}
    >
      <SkeletonList variant="list" count={3} label="Loading orders" />
    </ActivityScreen>
  );
}
