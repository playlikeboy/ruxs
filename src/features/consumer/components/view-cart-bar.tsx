"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { formatINR } from "@/core/money";
import { cartCount, cartSubtotal, useCart } from "./cart-store";

export function ViewCartBar({ onlyFor }: { onlyFor?: string }) {
  const cart = useCart();
  if (!cart || (onlyFor && cart.vendorSlug !== onlyFor)) return null;
  const count = cartCount(cart);

  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md px-4 pb-3">
      <Link
        href="/app/cart"
        className="flex h-14 items-center justify-between gap-3 rounded-control bg-accent px-4 text-white transition-colors hover:bg-accent/90 active:scale-[0.98] motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[13px] font-bold tabular-nums">
            {count} {count === 1 ? "item" : "items"} · {formatINR(cartSubtotal(cart))}
          </span>
          <span className="truncate text-[13px]">from {cart.vendorName}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-[15px] font-semibold">
          View cart <ShoppingBag className="h-5 w-5" aria-hidden="true" />
        </span>
      </Link>
    </div>
  );
}
