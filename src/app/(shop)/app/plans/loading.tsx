import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <ActivityScreen header={<ScreenHeader title="Plans and bills" back="/app/account" backLabel="Back to Account" />}>
      <SkeletonList variant="list" count={2} label="Loading today" />
      <SkeletonList variant="rows" count={2} label="Loading plans" />
    </ActivityScreen>
  );
}
