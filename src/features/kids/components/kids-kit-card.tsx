"use client";

import { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { cn } from "@/components/ui/cn";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import { cartActions, useCart } from "@/features/consumer/components/cart-store";
import type { KidsKitItem } from "../types";

/** A learning kit delivered home, added straight to the cart. */
export function KidsKitCard({ item }: { item: KidsKitItem }) {
  const [justAdded, setJustAdded] = useState(false);
  const inCart = useCart()?.items.find((i) => i.productId === item.productId);

  const add = () => {
    cartActions.add(
      { vendorSlug: item.vendor.slug, vendorName: item.vendor.name, deliveryFeePaise: 0, minOrderPaise: 0 },
      { productId: item.productId, name: item.name, unitPricePaise: item.pricePaise, isVeg: null },
      true
    );
    setJustAdded(true);
  };

  // Reset the "Added" confirmation; cleared if the card unmounts first.
  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 1800);
    return () => clearTimeout(t);
  }, [justAdded]);

  return (
    <article className="flex gap-3 rounded-[20px] border border-kids-ink/10 bg-white p-3">
      <CoverArt theme="kits" className="h-20 w-20 shrink-0 rounded-control" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-kids-ink">{item.name}</h3>
        <p className="mt-0.5 truncate text-[13px] text-kids-ink/75">
          {item.vendor.name} · Ages {item.minAge}–{item.maxAge}
        </p>
        {item.nonToxicCertified && (
          <p className="mt-1.5">
            <Pill tone="good">Non-toxic</Pill>
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <PriceTag paise={item.pricePaise} tone="kids" />
          <button
            type="button"
            onClick={add}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink",
              justAdded ? "bg-good" : "bg-kids-ink hover:bg-kids-ink/90"
            )}
          >
            {justAdded ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            <span aria-live="polite">{justAdded ? "Added" : inCart ? `Add (${inCart.qty})` : "Add"}</span>
            <span className="sr-only"> {item.name}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
