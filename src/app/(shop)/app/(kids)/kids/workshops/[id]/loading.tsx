import { ScreenHeader } from "@/components/app-ui/screen-header";
import { DetailScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <DetailScreen tone="kids" header={<ScreenHeader tone="kids" title="Workshop" back="/app/kids/workshops" backLabel="Back to Workshops" />}
      hero={<SkeletonList variant="detail" count={1} tone="kids" label="Loading workshop" />}
    />
  );
}
