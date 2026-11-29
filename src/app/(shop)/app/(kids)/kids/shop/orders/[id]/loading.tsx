import { ActivityScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Order skeleton: status steps, then item rows. */
export default function StoreOrderLoading() {
  return (
    <ActivityScreen header={<ScreenHeader title="Order" back="/app/kids/shop/orders" backLabel="Back to orders" />}>
      <div className="h-40 animate-pulse rounded-ui-card bg-sunken motion-reduce:animate-none" aria-hidden="true" />
      <SkeletonList variant="list" count={2} label="Loading order" />
    </ActivityScreen>
  );
}
