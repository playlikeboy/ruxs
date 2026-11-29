import { DetailScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Product page skeleton: hero, title and price, then the facts. */
export default function StoreProductLoading() {
  return (
    <DetailScreen
      tone="kids"
      header={<ScreenHeader title="RUXs Store" titleAs="span" back="/app/kids/shop" backLabel="Back to the store" tone="kids" />}
      hero={<SkeletonList variant="detail" tone="kids" label="Loading product" />}
    />
  );
}
