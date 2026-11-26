"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus } from "lucide-react";
import {
  cartActions,
  useCart,
  type CartItem,
  type StoreInfo,
} from "./cart-store";
import { actionClass } from "@/components/app-ui/tone";

export function AddToCart({
  store,
  item,
  disabled,
}: {
  store: StoreInfo;
  item: Omit<CartItem, "qty">;
  disabled?: boolean;
}) {
  const cart = useCart();
  const [askReplace, setAskReplace] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();

  // The replace-cart sheet takes focus and closes on Escape, like any dialog.
  useEffect(() => {
    if (!askReplace) return;
    const previous = document.activeElement as HTMLElement | null;
    keepRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAskReplace(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [askReplace]);
  const qty =
    cart?.vendorSlug === store.vendorSlug
      ? (cart.items.find((i) => i.productId === item.productId)?.qty ?? 0)
      : 0;

  if (disabled) {
    return (
      <span className="inline-flex h-11 w-24 items-center justify-center rounded-control border border-line bg-app-canvas text-[13px] font-semibold text-muted">
        Unavailable
      </span>
    );
  }

  return (
    <>
      {qty === 0 ? (
        <button
          type="button"
          onClick={() => {
            if (!cartActions.add(store, item)) setAskReplace(true);
          }}
          aria-label={`Add ${item.name} to cart`}
          className="h-11 w-24 rounded-control border border-accent/30 bg-surface text-[15px] font-semibold text-accent transition-colors hover:bg-brand-peach/40 active:scale-95 motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Add
        </button>
      ) : (
        <div className="flex h-11 w-24 items-center justify-between rounded-control bg-accent text-white">
          <button
            type="button"
            aria-label={`Remove one ${item.name}`}
            onClick={() => cartActions.setQty(item.productId, qty - 1)}
            className="flex h-full w-9 items-center justify-center rounded-l-control focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
          >
            <Minus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
          <span className="text-[15px] font-bold tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            aria-label={`Add one ${item.name}`}
            onClick={() => cartActions.setQty(item.productId, qty + 1)}
            disabled={qty >= 20}
            className="flex h-full w-9 items-center justify-center rounded-r-control focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {askReplace &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
            onClick={(e) => {
              if (e.target === e.currentTarget) setAskReplace(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={`${dialogId}-title`}
              aria-describedby={`${dialogId}-text`}
              className="w-full max-w-md rounded-t-[20px] bg-surface p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              <h2
                id={`${dialogId}-title`}
                className="text-[17px] font-semibold text-ink"
              >
                Start a new cart?
              </h2>
              <p id={`${dialogId}-text`} className="mt-1.5 text-[15px] text-muted">
                Your cart has items from {cart?.vendorName}. Each order comes
                from one store, so adding this clears them.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  ref={keepRef}
                  type="button"
                  onClick={() => setAskReplace(false)}
                  className={actionClass("daily", "secondary")}
                >
                  Keep cart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cartActions.add(store, item, true);
                    setAskReplace(false);
                  }}
                  className={actionClass("daily", "primary")}
                >
                  Start new
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
