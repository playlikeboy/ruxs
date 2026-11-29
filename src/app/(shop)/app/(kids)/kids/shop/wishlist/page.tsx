import type { Metadata } from "next";
import { Heart } from "lucide-react";
import { getMyStoreWishlist } from "@/features/store/queries";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StockAlertButton } from "@/features/store/components/stock-alert-button";
import { CatalogScreen } from "@/components/app-ui/screen";
import { CardGrid } from "@/components/app-ui/media-card";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";

export const metadata: Metadata = { title: "Wishlist · RUXs Store" };

/** Saved products: Catalog (kids) grid, each tile with its heart; sold-out ones offer "Notify me". */
export default async function StoreWishlistPage() {
  const items = await getMyStoreWishlist();

  return (
    <CatalogScreen
      tone="kids"
      header={<StoreBar title="Wishlist" back="/app/kids/shop" />}
      count={`${items.length} saved ${items.length === 1 ? "product" : "products"}`}
      empty={
        items.length === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={Heart}
            title="Nothing saved yet"
            body="Tap the heart on any product to keep it here."
            action={
              <AppButtonLink tone="kids" href="/app/kids/shop">
                Browse the store
              </AppButtonLink>
            }
          />
        ) : undefined
      }
    >
      <CardGrid label="Saved products">
        {items.map((p) => (
          <li key={p.id} className="flex flex-col gap-2">
            <div className="flex-1">
              <StoreProductCard product={p} wishlisted refreshOnWishlistChange />
            </div>
            {p.stock.kind === "out" && <StockAlertButton productId={p.id} name={p.name} subscribed={p.stockAlert} size="sm" />}
          </li>
        ))}
      </CardGrid>
    </CatalogScreen>
  );
}
