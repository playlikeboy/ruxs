"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";
import {
  cartActions,
  useCart,
  type CartItem,
  type StoreInfo,
} from "./cart-store";
import { AppButton } from "@/components/app-ui/button";
import { QuantityStepper } from "@/components/app-ui/quantity-stepper";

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
    return <span className="inline-flex min-h-11 items-center text-ui-caption font-semibold text-muted">Unavailable</span>;
  }

  return (
    <>
      {qty === 0 ? (
        <AppButton
          variant="secondary"
          size="sm"
          icon={Plus}
          onClick={() => {
            if (!cartActions.add(store, item)) setAskReplace(true);
          }}
          aria-label={`Add ${item.name} to bag`}
        >
          Add
        </AppButton>
      ) : (
        <QuantityStepper value={qty} max={20} label={item.name} onChange={(next) => cartActions.setQty(item.productId, next)} />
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
              className="w-full max-w-md rounded-t-ui-sheet bg-surface p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-ui-float"
            >
              <h2 id={`${dialogId}-title`} className="text-ui-title text-ink">
                Start a new bag?
              </h2>
              <p id={`${dialogId}-text`} className="mt-1.5 text-ui-body text-muted">
                Your bag has items from {cart?.vendorName}. Each order comes from one store, so adding this clears them.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <AppButton ref={keepRef} variant="secondary" onClick={() => setAskReplace(false)}>
                  Keep bag
                </AppButton>
                <AppButton
                  onClick={() => {
                    cartActions.add(store, item, true);
                    setAskReplace(false);
                  }}
                >
                  Start new
                </AppButton>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
