import { CheckoutScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Bag skeleton: the large header, then item rows. */
export default function BagLoading() {
  return (
    <CheckoutScreen header={<ScreenHeader size="large" title="Bag" />}>
      <SkeletonList variant="list" count={3} label="Loading your bag" />
    </CheckoutScreen>
  );
}
