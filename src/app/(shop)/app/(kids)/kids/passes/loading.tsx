import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <ActivityScreen tone="kids" header={<ScreenHeader tone="kids" title="Passes" back="/app/account" backLabel="Back to Account" />}>
      <SkeletonList variant="list" count={3} tone="kids" label="Loading passes" />
    </ActivityScreen>
  );
}
