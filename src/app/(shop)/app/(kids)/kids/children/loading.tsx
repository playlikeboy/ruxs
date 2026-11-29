import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SettingsScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <SettingsScreen tone="kids" header={<ScreenHeader tone="kids" title="Children" back="/app/account" backLabel="Back to Account" />}>
      <SkeletonList variant="list" count={2} tone="kids" label="Loading children" />
    </SettingsScreen>
  );
}
