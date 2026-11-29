"use client";

import { Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/components/ui/cn";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { QuantityStepper } from "@/components/app-ui/quantity-stepper";
import { formatINR } from "@/core/money";
import { bagActions, bagQty, useStoreBag, type BagItem } from "./bag-store";

/**
 * Add a RUXs Store product to the bag, then a − qty + stepper once it is in.
 * - `size="sm"`: a full-width secondary "Add" inside a product tile.
 * - `size="lg"`: the product page's one primary action, "Add to bag · ₹N",
 *   then the stepper plus "View bag" (to the one Bag at /app/cart).
 */
export function AddToBagButton({ item, size = "sm" }: { item: Omit<BagItem, "qty">; size?: "sm" | "lg" }) {
  const qty = bagQty(useStoreBag(), item.productId);
  const lg = size === "lg";

  if (item.maxQty <= 0) {
    // Tiles already say "Out of stock" in their pill; only the product page needs a (disabled) button.
    if (!lg) return null;
    return (
      <AppButton tone="kids" variant="secondary" block disabled>
        Out of stock
      </AppButton>
    );
  }

  function add() {
    if (!bagActions.add(item)) toast.error("Your bag is full. Check out or remove an item first.");
    else if (lg) toast.success("Added to bag");
  }

  if (qty === 0) {
    return lg ? (
      <AppButton tone="kids" icon={ShoppingBag} block onClick={add}>
        Add to bag · <span className="tabular-nums">{formatINR(item.unitPricePaise)}</span>
      </AppButton>
    ) : (
      <AppButton tone="kids" variant="secondary" size="sm" icon={Plus} block onClick={add} aria-label={`Add ${item.name} to bag`}>
        Add
      </AppButton>
    );
  }

  const stepper = (
    <QuantityStepper
      tone="kids"
      value={qty}
      max={item.maxQty}
      label={item.name}
      onChange={(n) => bagActions.setQty(item.productId, n)}
      className={cn("justify-between", lg ? "shrink-0" : "flex w-full")}
    />
  );

  if (!lg) return stepper;
  return (
    <div className="flex w-full items-center gap-3">
      {stepper}
      <AppButtonLink tone="kids" href="/app/cart" icon={ShoppingBag} className="min-w-0 flex-1">
        View bag
      </AppButtonLink>
    </div>
  );
}
