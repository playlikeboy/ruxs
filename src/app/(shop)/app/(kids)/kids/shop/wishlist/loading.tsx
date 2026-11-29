import { CatalogScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Wishlist skeleton: the two-column product grid. */
export default function StoreWishlistLoading() {
  return (
    <CatalogScreen tone="kids" header={<ScreenHeader title="Wishlist" back="/app/kids/shop" backLabel="Back to the store" tone="kids" />}>
      <SkeletonList variant="grid" count={4} tone="kids" label="Loading your wishlist" />
    </CatalogScreen>
  );
}
