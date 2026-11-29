"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MapPin, ShoppingBag } from "lucide-react";
import { formatINR } from "@/core/money";
import { percentLabel, priceBreakup, type PricingRules } from "@/core/pricing";
import { SLOT_LABEL } from "@/config/service-kinds";
import { placeOrder } from "@/features/consumer/actions";
import { startOrderPayment } from "@/features/payments/actions";
import { useRazorpay } from "@/features/payments/components/use-razorpay";
import { BagCheckout } from "@/features/store/components/bag-checkout";
import { useStoreBag, useStoreBagReady } from "@/features/store/components/bag-store";
import type { StoreCheckoutPrefill } from "@/features/store/types";
import { cartActions, cartSubtotal, useCart, useCartReady, type Cart } from "./cart-store";
import { VegMark } from "./veg-mark";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppField, ChoiceCard, inputClass } from "@/components/app-ui/field";
import { SummaryList } from "@/components/app-ui/fact-list";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Notice } from "@/components/app-ui/notice";
import { QuantityStepper } from "@/components/app-ui/quantity-stepper";
import { Section } from "@/components/app-ui/section";
import { SkeletonList } from "@/components/app-ui/skeleton-list";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";

const NO_RULES: PricingRules = { gstBps: 0, pricesIncludeGst: true, discountBps: 0, commissionBps: 0 };
const SLOTS = ["asap", "morning", "lunch", "evening", "dinner"] as const;

/** Keeps the last content clear of the pinned action bar (the template only knows about server-rendered actions). */
export function StickyClearance() {
  return <div aria-hidden="true" className="h-20" />;
}

/**
 * The one Bag (/app/cart). Two independent checkouts on one Checkout screen:
 * the neighbourhood store (cart-store, pay on delivery / monthly bill / online)
 * and the RUXs Store (bag-store, shipped by RUXs). Only one primary action is
 * pinned: the local "Place order" when the local cart has items, otherwise the
 * Store's pay button. Both carts live in browser storage, so nothing renders
 * until both are read.
 */
export function Bag({
  address,
  name,
  onlineEnabled,
  storePrefill,
}: {
  address: string | null;
  name: string | null;
  onlineEnabled: boolean;
  storePrefill: StoreCheckoutPrefill;
}) {
  const cart = useCart();
  const cartReady = useCartReady();
  const bag = useStoreBag();
  const bagReady = useStoreBagReady();

  if (!cartReady || !bagReady) return <SkeletonList variant="list" count={3} label="Loading your bag" />;

  if (!cart && !bag) {
    return (
      <AppEmptyState
        icon={ShoppingBag}
        title="Your bag is empty"
        body="Add meals, water or milk from a nearby store, or kits and toys from the RUXs Store."
        action={
          <div className="flex flex-col items-center gap-2">
            <AppButtonLink href="/app">Explore stores</AppButtonLink>
            <AppButtonLink href="/app/kids/shop" variant="quiet">
              Browse the RUXs Store
            </AppButtonLink>
          </div>
        }
      />
    );
  }

  return (
    <>
      {cart && bag && (
        <Notice kind="info" title="Two checkouts">
          Local stores and the RUXs Store deliver separately, so each part of your bag is paid for on its own.
        </Notice>
      )}
      {cart && <LocalCheckout cart={cart} address={address} name={name} onlineEnabled={onlineEnabled} />}
      {bag && <BagCheckout prefill={storePrefill} onlineEnabled={onlineEnabled} primary={!cart} />}
      <StickyClearance />
    </>
  );
}

/** Radio chips for a short single choice (delivery slot). Real radios, so arrow keys work. */
/** "Morning (7–10 am)" -> { title: "Morning", sub: "7–10 am" }. */
function slotParts(label: string): { title: string; sub?: string } {
  const m = /^(.*?)\s*\((.*)\)$/.exec(label);
  return m ? { title: m[1]!, sub: m[2] } : { title: label };
}

/** The neighbourhood store's part of the Bag: items, delivery, payment, bill, and the pinned "Place order". */
function LocalCheckout({ cart, address, name, onlineEnabled }: { cart: Cart; address: string | null; name: string | null; onlineEnabled: boolean }) {
  const router = useRouter();
  const [clientKey] = useState(() => crypto.randomUUID());
  const [deliverOn, setDeliverOn] = useState<"today" | "tomorrow">("today");
  const [slot, setSlot] = useState<(typeof SLOTS)[number]>("asap");
  const [paymentMode, setPaymentMode] = useState<"online" | "cod" | "monthly_bill">(onlineEnabled ? "online" : "cod");
  const { pay, busy: paying } = useRazorpay();
  const [notes, setNotes] = useState("");
  const [pending, startTransition] = useTransition();

  const subtotal = cartSubtotal(cart);
  const rules = cart.pricing ?? NO_RULES;
  const bill = priceBreakup(subtotal, cart.deliveryFeePaise, rules);
  const total = bill.totalPaise;
  const belowMin = subtotal < cart.minOrderPaise;
  const itemCount = cart.items.reduce((n, i) => n + i.qty, 0);
  const busy = pending || paying;

  function submit() {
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

  const payOptions = [
    ...(onlineEnabled ? [{ id: "online" as const, title: "Pay online", sub: "UPI, cards or netbanking" }] : []),
    { id: "cod" as const, title: "Pay on delivery", sub: "Cash or UPI when it arrives" },
    { id: "monthly_bill" as const, title: "Add to monthly bill", sub: "Settle with your plan bill on the 1st" },
  ];

  const summaryLines = [
    { label: "Item total", paise: bill.itemsPaise },
    ...(bill.discountPaise > 0 ? [{ label: `Store discount${rules.discountBps ? ` (${percentLabel(rules.discountBps)})` : ""}`, paise: -bill.discountPaise }] : []),
    ...(bill.gstPaise > 0 && !rules.pricesIncludeGst ? [{ label: `GST${rules.gstBps ? ` ${percentLabel(rules.gstBps)}` : ""}`, paise: bill.gstPaise }] : []),
    { label: "Delivery fee", paise: bill.deliveryFeePaise, freeLabel: "Free" },
  ];
  const summaryNote = [
    bill.gstPaise > 0 && rules.pricesIncludeGst ? `Prices include GST of ${formatINR(bill.gstPaise)}.` : null,
    paymentMode === "online" && bill.commissionPaise > 0 ? `Includes a RUXs fee of ${formatINR(bill.commissionPaise)}, paid by the store. You don't pay extra.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Section title={cart.vendorName} lead="Local store · delivered by the store" href={`/app/store/${cart.vendorSlug}`} linkLabel="Add items">
      <div className="space-y-6">
        <ListGroup label={`Items from ${cart.vendorName}`}>
          {cart.items.map((item) => (
            <li key={item.productId} className="flex gap-3 px-4 py-3">
              {/* Same line grammar as the RUXs Store lines below: name and line total, unit price, stepper. */}
              <span className="mt-1 shrink-0">
                <VegMark isVeg={item.isVeg} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="line-clamp-2 text-ui-body font-semibold text-ink">{item.name}</p>
                  <p className="shrink-0 text-ui-body font-semibold tabular-nums text-ink">{formatINR(item.unitPricePaise * item.qty)}</p>
                </div>
                <p className="text-ui-caption tabular-nums text-muted">{formatINR(item.unitPricePaise)} each</p>
                <div className="mt-2">
                  <QuantityStepper value={item.qty} max={20} label={item.name} onChange={(n) => cartActions.setQty(item.productId, n)} />
                </div>
              </div>
            </li>
          ))}
        </ListGroup>

        <AppField label="Note for the store" htmlFor="cart-note" optional>
          <input id="cart-note" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Less spicy, ring the bell twice…" className={inputClass()} />
        </AppField>

        <Section title="Where" level={3}>
          <ListGroup label="Delivery address">
            <ListRow
              icon={MapPin}
              title={name ? `Deliver to ${name}` : "Deliver to"}
              sub={address ?? "No address saved yet"}
              href="/app/account?next=/app/cart"
              chevron={false}
              trailing={<span className="text-ui-body font-semibold text-accent">{address ? "Change" : "Add"}</span>}
            />
          </ListGroup>
        </Section>

        <Section title="When" level={3}>
          <fieldset className="space-y-2">
            <legend className="text-ui-caption font-semibold text-muted">Day</legend>
            <div className="grid grid-cols-2 gap-3">
              {(["today", "tomorrow"] as const).map((d) => (
                <ChoiceCard key={d} name="cart-day" value={d} title={d === "today" ? "Today" : "Tomorrow"} checked={deliverOn === d} onChange={() => setDeliverOn(d)} />
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-2 pt-2">
            <legend className="text-ui-caption font-semibold text-muted">Time</legend>
            <div className="grid grid-cols-2 gap-3">
              {SLOTS.map((s) => {
                const { title, sub } = slotParts(SLOT_LABEL[s] ?? s);
                return (
                  <div key={s} className={s === "asap" ? "col-span-2" : undefined}>
                    <ChoiceCard name="cart-slot" value={s} title={title} sub={sub} checked={slot === s} onChange={() => setSlot(s)} />
                  </div>
                );
              })}
            </div>
          </fieldset>
        </Section>

        <Section title="How to pay" level={3}>
          <fieldset className="space-y-3">
            <legend className="sr-only">How to pay</legend>
            {payOptions.map((o) => (
              <ChoiceCard key={o.id} name="cart-payment" value={o.id} title={o.title} sub={o.sub} checked={paymentMode === o.id} onChange={() => setPaymentMode(o.id)} />
            ))}
          </fieldset>
        </Section>

        <SummaryList lines={summaryLines} totalLabel="To pay" totalPaise={total} note={summaryNote || undefined} />
        {belowMin && (
          <Notice kind="warn" title={`Minimum order is ${formatINR(cart.minOrderPaise)}`}>
            Add {formatINR(cart.minOrderPaise - subtotal)} more from {cart.vendorName} to place this order.
          </Notice>
        )}
      </div>

      <StickyActionBar>
        <ActionSummary caption={`${itemCount} ${itemCount === 1 ? "item" : "items"} · to pay`} value={formatINR(total)} />
        {address ? (
          <AppButton disabled={belowMin} pending={busy} onClick={submit} className="shrink-0">
            {busy ? "Placing order…" : paymentMode === "online" ? "Pay and order" : "Place order"}
          </AppButton>
        ) : (
          <AppButtonLink href="/app/account?next=/app/cart" icon={MapPin} className="shrink-0">
            Add address
          </AppButtonLink>
        )}
      </StickyActionBar>
    </Section>
  );
}
