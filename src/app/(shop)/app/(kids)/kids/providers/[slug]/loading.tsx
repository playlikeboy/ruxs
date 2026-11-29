import { ScreenHeader } from "@/components/app-ui/screen-header";
import { DetailScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <DetailScreen tone="kids" header={<ScreenHeader tone="kids" title="Provider" back="/app/kids/activities" backLabel="Back to Classes" />}
      hero={<SkeletonList variant="detail" count={1} tone="kids" label="Loading provider" />}
    />
  );
}
