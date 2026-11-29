"use client";

import { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { MediaCard } from "@/components/app-ui/media-card";
import { Pill } from "@/components/app-ui/pill";
import { actionClass } from "@/components/app-ui/tone";
import { cartActions, useCart } from "@/features/consumer/components/cart-store";
import type { KidsKitItem } from "../types";

/**
 * A learning kit from a local store, as a grid tile. It has no page of its own,
 * so the card opens the store that sells it; "Add" puts it straight into the Bag.
 */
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

  const Icon = justAdded ? Check : Plus;
  return (
    <MediaCard
      tone="kids"
      aspect="square"
      href={`/app/store/${item.vendor.slug}`}
      title={item.name}
      meta={`Ages ${item.minAge}–${item.maxAge} · ${item.vendor.name}`}
      cover={<CoverArt theme={item.category === "all" ? "kits" : item.category} />}
      pricePaise={item.pricePaise}
      pill={item.nonToxicCertified ? <Pill tone="good">Non-toxic</Pill> : undefined}
      action={
        <button type="button" onClick={add} className={actionClass("kids", "secondary", "px-3", "sm")}>
          <Icon className="h-4 w-4" aria-hidden="true" />
          <span aria-live="polite">{justAdded ? "Added" : inCart ? `${inCart.qty}` : "Add"}</span>
          <span className="sr-only">
            {justAdded ? ` ${item.name} to bag` : inCart ? ` in bag. Add another ${item.name}` : ` ${item.name} to bag`}
          </span>
        </button>
      }
    />
  );
}
