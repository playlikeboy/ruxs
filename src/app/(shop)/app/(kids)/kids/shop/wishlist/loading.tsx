import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Wishlist skeleton: the two-column product grid. */
export default function StoreWishlistLoading() {
  return (
    <div className="pt-6">
      <SkeletonList variant="grid" count={4} tone="kids" label="Loading your wishlist" />
    </div>
  );
}
