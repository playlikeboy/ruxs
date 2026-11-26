"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CreditCard, MapPin, Minus, Plus, ShoppingBag, Wallet, ReceiptIndianRupee } from "lucide-react";
import { formatINR } from "@/core/money";
import { SLOT_LABEL } from "@/config/service-kinds";
import { placeOrder } from "@/features/consumer/actions";
import { startOrderPayment } from "@/features/payments/actions";
import { useRazorpay } from "@/features/payments/components/use-razorpay";
import { cartActions, cartSubtotal, useCart, useCartReady } from "./cart-store";
import { PriceBreakupList } from "./price-breakup";
import { priceBreakup, type PricingRules } from "@/core/pricing";
import { VegMark } from "./veg-mark";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { SkeletonList } from "@/components/app-ui/skeleton-list";
import { StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { actionClass } from "@/components/app-ui/tone";

const NO_RULES: PricingRules = { gstBps: 0, pricesIncludeGst: true, discountBps: 0, commissionBps: 0 };
/** One elevation per panel: a hairline border, no extra shadow. */
const PANEL = "rounded-card border border-line bg-surface p-4";

const SLOTS = ["asap", "morning", "lunch", "evening", "dinner"] as const;

export function Checkout({ address, name, onlineEnabled }: { address: string | null; name: string | null; onlineEnabled: boolean }) {
  const router = useRouter();
  const cart = useCart();
  const ready = useCartReady();
  const [clientKey] = useState(() => crypto.randomUUID());
  const [deliverOn, setDeliverOn] = useState<"today" | "tomorrow">("today");
  const [slot, setSlot] = useState<(typeof SLOTS)[number]>("asap");
  const [paymentMode, setPaymentMode] = useState<"online" | "cod" | "monthly_bill">(onlineEnabled ? "online" : "cod");
  const { pay, busy: paying } = useRazorpay();
  const [notes, setNotes] = useState("");
  const [pending, startTransition] = useTransition();

  // The cart lives in browser storage: hold a skeleton until it is read, so a
  // full cart never flashes the empty state first.
  if (!ready) {
    return (
      <div className="px-4 pt-2">
        <SkeletonList variant="list" count={3} label="Loading your cart" />
      </div>
    );
  }

  if (!cart) {
    return (
      <AppEmptyState
        className="pt-16"
        icon={ShoppingBag}
        title="Your cart is empty"
        body="Add meals, water or anything else from a nearby store."
        action={
          <Link href="/app" className={actionClass("daily", "primary")}>
            Explore stores
          </Link>
        }
      />
    );
  }

  const subtotal = cartSubtotal(cart);
  const rules = cart.pricing ?? NO_RULES;
  const bill = priceBreakup(subtotal, cart.deliveryFeePaise, rules);
  const total = bill.totalPaise;
  const belowMin = subtotal < cart.minOrderPaise;

  function submit() {
    if (!cart) return;
    startTransition(async () => {
      const res = await placeOrder({
        clientKey,
        vendorSlug: cart.vendorSlug,
        items: cart.items.map((i) => ({ productId: i.productId, qty: i.qty })),
        deliverOn,
        slot,
        paymentMode,
        notes: notes || undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      cartActions.clear();
      if (paymentMode !== "online") {
        toast.success("Order placed");
        router.push(`/app/orders/${res.orderId}`);
        return;
      }
      const start = await startOrderPayment({ orderId: res.orderId });
      if (start.ok) {
        const outcome = await pay(start.checkout);
        if (outcome.status === "paid") toast.success("Paid · order placed");
        else if (outcome.status === "failed") toast.error(outcome.error);
        else toast("Payment not finished. You can pay from the order page.");
      } else {
        toast.error(start.error);
      }
      router.push(`/app/orders/${res.orderId}`);
    });
  }

  return (
    <div className="space-y-4 px-4 pb-44">
      <section className={PANEL}>
        <Link
          href={`/app/store/${cart.vendorSlug}`}
          className="inline-flex min-h-11 items-center rounded-control text-[15px] font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {cart.vendorName}
        </Link>
        <ul className="mt-1 divide-y divide-line">
          {cart.items.map((item) => (
            <li key={item.productId} className="flex items-center gap-3 py-3">
              <VegMark isVeg={item.isVeg} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium text-ink">{item.name}</p>
                <p className="text-[13px] font-semibold text-ink tabular-nums">{formatINR(item.unitPricePaise * item.qty)}</p>
              </div>
              <div className="flex h-11 shrink-0 items-center rounded-control border border-accent/30 text-accent">
                <button
                  type="button"
                  aria-label={`Remove one ${item.name}`}
                  className="flex h-full w-10 items-center justify-center rounded-l-control focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                  onClick={() => cartActions.setQty(item.productId, item.qty - 1)}
                >
                  <Minus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                </button>
                <span className="w-6 text-center text-[15px] font-bold tabular-nums" aria-live="polite">{item.qty}</span>
                <button
                  type="button"
                  aria-label={`Add one ${item.name}`}
                  className="flex h-full w-10 items-center justify-center rounded-r-control focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:opacity-40"
                  disabled={item.qty >= 20}
                  onClick={() => cartActions.setQty(item.productId, item.qty + 1)}
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <label className="mt-2 block">
          <span className="sr-only">Note for the store</span>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder="Note for the store (optional)"
            className="h-12 w-full rounded-control bg-app-canvas px-3.5 text-base text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </label>
      </section>

      <section className={PANEL}>
        <h2 className="text-[15px] font-semibold text-ink">When</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["today", "tomorrow"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDeliverOn(d)}
              aria-pressed={deliverOn === d}
              className={
                "h-11 rounded-control border text-[15px] font-semibold capitalize transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
                (deliverOn === d ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink/30")
              }
            >
              {d}
            </button>
          ))}
        </div>
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {SLOTS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSlot(s)}
              aria-pressed={slot === s}
              className={
                "min-h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
                (slot === s ? "border-ink bg-ink text-white" : "border-line text-ink hover:border-ink/30")
              }
            >
              {SLOT_LABEL[s]}
            </button>
          ))}
        </div>
      </section>

      <section className={PANEL}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-3">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <h2 className="text-[15px] font-semibold text-ink">{name ? `Deliver to ${name}` : "Deliver to"}</h2>
              <p className="mt-0.5 text-[15px] text-muted">{address ?? "No address saved yet"}</p>
            </div>
          </div>
          <Link
            href="/app/account?next=/app/cart"
            className="-my-2 inline-flex min-h-11 shrink-0 items-center rounded-control px-1 text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {address ? "Change" : "Add"}
          </Link>
        </div>
      </section>

      <section className={PANEL}>
        <h2 id="checkout-payment" className="text-[15px] font-semibold text-ink">Payment</h2>
        <div className="mt-3 space-y-2" role="radiogroup" aria-labelledby="checkout-payment">
          {[
            ...(onlineEnabled
              ? [{ id: "online" as const, title: "Pay online", text: "UPI, cards or netbanking", Icon: CreditCard }]
              : []),
            { id: "cod" as const, title: "Pay on delivery", text: "Cash or UPI when it arrives", Icon: Wallet },
            { id: "monthly_bill" as const, title: "Add to monthly bill", text: "Settle with your plan bill on the 1st", Icon: ReceiptIndianRupee },
          ].map(({ id, title, text, Icon }) => (
            <label key={id} className={"flex min-h-14 cursor-pointer items-center gap-3 rounded-control border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent " + (paymentMode === id ? "border-ink" : "border-line hover:border-ink/30")}>
              <input type="radio" name="payment" className="sr-only" checked={paymentMode === id} onChange={() => setPaymentMode(id)} />
              <Icon className="h-5 w-5 text-muted" aria-hidden="true" />
              <span className="flex-1">
                <span className="block text-[15px] font-semibold text-ink">{title}</span>
                <span className="block text-[13px] text-muted">{text}</span>
              </span>
              <span className={"h-5 w-5 rounded-full border-2 " + (paymentMode === id ? "border-[6px] border-ink" : "border-muted/50")} aria-hidden="true" />
            </label>
          ))}
        </div>
      </section>

      <section className={PANEL}>
        <h2 className="text-[15px] font-semibold text-ink">Bill details</h2>
        <div className="mt-3">
          <PriceBreakupList breakup={bill} gstBps={rules.gstBps} gstIncluded={rules.pricesIncludeGst} discountBps={rules.discountBps} showFee={paymentMode === "online"} />
        </div>
        {belowMin && (
          <p className="mt-3 text-[13px] font-medium text-warn tabular-nums">
            Minimum order is {formatINR(cart.minOrderPaise)}. Add {formatINR(cart.minOrderPaise - subtotal)} more.
          </p>
        )}
      </section>

      <StickyActionBar>
        <p className="min-w-0 leading-tight">
          <span className="block text-[17px] font-bold text-ink tabular-nums">{formatINR(total)}</span>
          <span className="block text-[13px] text-muted">Total</span>
        </p>
        {address ? (
          <button
            type="button"
            disabled={pending || paying || belowMin}
            onClick={submit}
            aria-busy={pending || paying}
            className={actionClass("daily", "primary", "ml-auto min-w-0 flex-1")}
          >
            {pending || paying ? "Placing order…" : paymentMode === "online" ? "Pay & place order" : "Place order"}
          </button>
        ) : (
          <Link href="/app/account?next=/app/cart" className={actionClass("daily", "primary", "ml-auto min-w-0 flex-1")}>
            Add address
          </Link>
        )}
      </StickyActionBar>
    </div>
  );
}
