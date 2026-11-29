"use client";

import { ShoppingBag } from "lucide-react";
import { AppButtonLink } from "@/components/app-ui/button";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { formatINR } from "@/core/money";
import { cartCount, cartSubtotal, useCart } from "./cart-store";

/**
 * "View bag" footer for screens that show a store's items. Renders nothing while
 * the local bag is empty (or, with `onlyFor`, holds another store's items).
 */
export function ViewCartBar({ onlyFor }: { onlyFor?: string }) {
  const cart = useCart();
  if (!cart || cart.items.length === 0 || (onlyFor && cart.vendorSlug !== onlyFor)) return null;
  const count = cartCount(cart);

  return (
    <StickyActionBar>
      <ActionSummary caption={`${count} ${count === 1 ? "item" : "items"} from ${cart.vendorName}`} value={formatINR(cartSubtotal(cart))} />
      <AppButtonLink href="/app/cart" icon={ShoppingBag}>
        View bag
      </AppButtonLink>
    </StickyActionBar>
  );
}
