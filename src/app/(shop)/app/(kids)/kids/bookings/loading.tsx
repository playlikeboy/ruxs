import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <ActivityScreen tone="kids" header={<ScreenHeader tone="kids" title="Bookings" back="/app/account" backLabel="Back to Account" />}>
      <SkeletonList variant="list" count={4} tone="kids" label="Loading bookings" />
    </ActivityScreen>
  );
}
