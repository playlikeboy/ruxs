import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";
import { getMyStoreWishlist } from "@/features/store/queries";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StockAlertButton } from "@/features/store/components/stock-alert-button";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";

export const metadata: Metadata = { title: "Wishlist · RUXs Store" };

export default async function StoreWishlistPage() {
  const items = await getMyStoreWishlist();

  return (
    <>
      <StoreBar title="Wishlist" back="/app/kids/shop" />
      <div className="space-y-4 pt-4">
        {items.length === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={Heart}
            title="Nothing saved yet"
            body="Tap the heart on a product to keep it here."
            action={
              <Link href="/app/kids/shop" className={actionClass("kids")}>
                Browse the store
              </Link>
            }
          />
        ) : (
          <>
            <p className="text-[13px] text-kids-ink/75" role="status">
              {items.length} saved {items.length === 1 ? "product" : "products"}
            </p>
            <ul role="list" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((p) => (
                <li key={p.id} className="flex flex-col gap-2">
                  <div className="flex-1">
                    <StoreProductCard product={p} wishlisted refreshOnWishlistChange />
                  </div>
                  {p.stock.kind === "out" && <StockAlertButton productId={p.id} name={p.name} subscribed={p.stockAlert} size="sm" />}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
