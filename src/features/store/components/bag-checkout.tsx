"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, ChevronDown, MapPin, RefreshCw, Trash2, Truck, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { formatINR } from "@/core/money";
import { INDIAN_STATES, normalizeCouponCode } from "@/core/store";
import { placeStoreOrder, quoteMyStoreBag, startStoreOrderPayment } from "@/features/store/actions";
import type { StoreBagQuote, StoreBagQuoteLine, StoreCheckoutPrefill, StorePaymentMode } from "@/features/store/types";
import { AppButton } from "@/components/app-ui/button";
import { AppField, ChoiceCard, fieldDescribedBy, inputClass } from "@/components/app-ui/field";
import { SummaryList } from "@/components/app-ui/fact-list";
import { ListGroup } from "@/components/app-ui/list-row";
import { Notice } from "@/components/app-ui/notice";
import { QuantityStepper } from "@/components/app-ui/quantity-stepper";
import { Section } from "@/components/app-ui/section";
import { SkeletonList } from "@/components/app-ui/skeleton-list";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { Thumb } from "@/components/app-ui/thumb";
import { TONE } from "@/components/app-ui/tone";
import { ADDRESS_FIELDS, addressErrors, displayPhone, loadSavedAddress, saveAddress, type AddressField, type CheckoutAddress } from "./address-store";
import { bagActions, useStoreBag, useStoreBagReady, type Bag } from "./bag-store";
import { StoreProductImage } from "./store-product-card";
import { useStoreRazorpay } from "./use-store-razorpay";

/* The Bag is a daily-tone Checkout screen; the RUXs Store part uses the same tone so one page reads as one system. */
const t = TONE.daily;
const SUMMARY = cn(
  "flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-ui-control text-ui-body font-semibold [&::-webkit-details-marker]:hidden",
  t.ink,
  t.focus
);

const ISSUE_TEXT: Record<NonNullable<StoreBagQuoteLine["issue"]>, string> = {
  unavailable: "No longer sold. Not included in this order.",
  out_of_stock: "Out of stock. Not included in this order.",
  qty_reduced: "Fewer left than you asked for. Quantity lowered.",
};

type QuoteState = { status: "loading" } | { status: "ready"; quote: StoreBagQuote; sig: string } | { status: "error"; error: string };

interface CheckoutProps {
  /** Starting address: my last store order, else my RUXs profile (getMyStoreCheckoutPrefill). */
  prefill: StoreCheckoutPrefill;
  /** Razorpay keys are configured on the server. */
  onlineEnabled: boolean;
  /**
   * True when this is the Bag's only checkout: its pay button is pinned in the
   * StickyActionBar as the screen's primary action. False when the local-store
   * cart owns the bar: the Store's button then sits at the end of its section.
   */
  primary?: boolean;
}

/**
 * The RUXs Store part of the Bag. Lines come from browser storage; every
 * price, stock cap, delivery charge, estimate, coupon and payment option comes
 * from the server quote (quoteMyStoreBag), which re-runs whenever the bag, the
 * PIN code, the state or the coupon changes.
 */
export function BagCheckout(props: CheckoutProps) {
  const bag = useStoreBag();
  const ready = useStoreBagReady();

  if (!ready) return <SkeletonList variant="list" count={2} label="Loading your RUXs Store bag" />;
  if (!bag) return null;

  // Mounted only in the browser, so the address can start from this device's saved copy.
  return <Checkout bag={bag} {...props} />;
}

function startingAddress(prefill: StoreCheckoutPrefill): CheckoutAddress {
  const saved = loadSavedAddress();
  if (saved) return saved;
  return {
    name: prefill.name,
    phone: displayPhone(prefill.phone),
    line1: prefill.line1,
    line2: prefill.line2,
    landmark: prefill.landmark,
    city: prefill.city,
    state: prefill.state,
    pincode: prefill.pincode,
  };
}

function Checkout({ bag, prefill, onlineEnabled, primary }: CheckoutProps & { bag: Bag }) {
  const router = useRouter();
  const { pay, busy: paying } = useStoreRazorpay();
  const [quoteState, setQuoteState] = useState<QuoteState>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  const [mode, setMode] = useState<StorePaymentMode | null>(null);
  const [notes, setNotes] = useState("");
  const [address, setAddress] = useState<CheckoutAddress>(() => startingAddress(prefill));
  // A complete saved address starts as a one-line summary; a missing or partial one starts open.
  const [editAddress, setEditAddress] = useState(() => Object.keys(addressErrors(address)).length > 0);
  const [touched, setTouched] = useState<Partial<Record<AddressField, boolean>>>({});
  const [couponInput, setCouponInput] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [pending, startTransition] = useTransition();
  const keyRef = useRef<{ sig: string; key: string } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => bag.items.map((i) => ({ productId: i.productId, qty: i.qty })), [bag]);
  // A half-typed PIN is not sent: delivery is priced once all six digits are in.
  const pin = address.pincode.length === 6 ? address.pincode : "";
  const sig = useMemo(
    () => [items.map((i) => `${i.productId}:${i.qty}`).join(","), pin, address.state, couponCode].join("|"),
    [items, pin, address.state, couponCode]
  );

  // Re-price on the server whenever the bag, destination or coupon changes (debounced for quick taps).
  useEffect(() => {
    if (items.length === 0) return;
    let live = true;
    const t = setTimeout(async () => {
      setQuoteState((s) => (s.status === "ready" ? s : { status: "loading" }));
      try {
        const res = await quoteMyStoreBag({ items, pincode: pin || undefined, state: address.state || undefined, couponCode: couponCode || undefined });
        if (!live) return;
        if (!res.ok) {
          setQuoteState({ status: "error", error: res.error });
          return;
        }
        setQuoteState({ status: "ready", quote: res.quote, sig });
        bagActions.sync(res.quote.removedProductIds, res.quote.lines);
      } catch {
        if (live) setQuoteState({ status: "error", error: "Could not check prices. Check your connection and try again." });
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // `sig` captures the items, destination and coupon; `retry` re-runs after an error.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, retry]);

  const quote = quoteState.status === "ready" ? quoteState.quote : null;
  const lineById = new Map((quote?.lines ?? []).map((l) => [l.productId, l]));
  const modes = (quote?.paymentModes ?? []).filter((m) => m !== "online" || onlineEnabled);
  const selected: StorePaymentMode | null = mode && modes.includes(mode) ? mode : (modes[0] ?? null);
  const delivery = quote?.delivery ?? null;
  const shipping = quote?.shipping ?? null;
  const coupon = quote?.coupon ?? null;
  const geofence = quote?.settings.serviceability === "geofence";
  // One-city mode only: the saved RUXs location decides whether we can deliver.
  const hasProfile = delivery?.hasProfile ?? false;
  const errors = addressErrors(address);
  const blockers = quote?.blockers ?? [];
  // The address form shows the PIN problem and the delivery panel the out-of-area message; list the rest by the bill.
  const otherBlockers = blockers.filter((b) => b !== delivery?.message && !(errors.pincode && /PIN code/i.test(b)));
  const buyable = (quote?.lines ?? []).filter((l) => l.qty > 0);
  // Never place an order from a quote for an older bag, destination or coupon.
  const fresh = quoteState.status === "ready" && quoteState.sig === sig;
  const checking = quoteState.status === "loading" || (quoteState.status === "ready" && !fresh);
  const blocked = blockers.some((b) => !(errors.pincode && /PIN code/i.test(b)));
  const canPlace = fresh && !!quote && !blocked && buyable.length > 0 && !!selected;

  function setField(field: AddressField, value: string) {
    setAddress((a) => ({ ...a, [field]: value }));
  }

  function fieldError(field: AddressField): string | undefined {
    return touched[field] ? errors[field] : undefined;
  }

  function applyCoupon() {
    const code = normalizeCouponCode(couponInput);
    if (!code) return;
    setCouponCode(code);
    // Same code again (after a bag change, say): ask the server once more.
    if (code === couponCode) setRetry((n) => n + 1);
  }

  function removeCoupon() {
    setCouponCode("");
    setCouponInput("");
  }

  function submit() {
    if (!quote || !selected) return;
    const firstBad = ADDRESS_FIELDS.find((f) => errors[f]);
    if (firstBad) {
      setTouched(Object.fromEntries(ADDRESS_FIELDS.map((f) => [f, true])));
      setEditAddress(true);
      toast.error("Check your delivery address");
      // The form may only now be rendering; focus once it is in the page.
      setTimeout(() => formRef.current?.querySelector<HTMLElement>(`[name="ship-${firstBad}"]`)?.focus(), 0);
      return;
    }
    const shipTo: CheckoutAddress = {
      name: address.name.trim(),
      phone: address.phone.trim(),
      line1: address.line1.trim(),
      line2: address.line2.trim(),
      landmark: address.landmark.trim(),
      city: address.city.trim(),
      state: address.state,
      pincode: address.pincode,
    };
    const appliedCode = coupon?.applied ? coupon.code : undefined;
    const orderItems = buyable.map((l) => ({ productId: l.productId, qty: l.qty }));
    const orderSig = [orderItems.map((i) => `${i.productId}:${i.qty}`).join(","), selected, appliedCode ?? "", JSON.stringify(shipTo)].join("|");
    // Same bag, address, coupon and mode = same key, so a double tap or retry never makes two orders.
    if (!keyRef.current || keyRef.current.sig !== orderSig) keyRef.current = { sig: orderSig, key: crypto.randomUUID() };
    const clientKey = keyRef.current.key;
    saveAddress(shipTo);

    startTransition(async () => {
      const res = await placeStoreOrder({
        clientKey,
        items: orderItems,
        paymentMode: selected,
        shipping: shipTo,
        couponCode: appliedCode,
        expectedTotalPaise: quote.totalPaise,
        notes: notes.trim() || undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        setRetry((n) => n + 1);
        return;
      }
      bagActions.clear();
      keyRef.current = null;
      const orderUrl = `/app/kids/shop/orders/${res.orderId}`;
      if (!res.needsPayment) {
        toast.success(`Order ${res.orderNumber} placed`);
        router.push(orderUrl);
        return;
      }
      const start = await startStoreOrderPayment({ orderId: res.orderId });
      if (start.ok) {
        const outcome = await pay(start.checkout);
        if (outcome.status === "paid") toast.success(`Paid. Order ${res.orderNumber} placed`);
        else if (outcome.status === "failed") toast.error(outcome.error);
        else toast("Payment not finished. Pay from the order page to keep your items.");
      } else {
        toast.error(start.error);
      }
      router.push(orderUrl);
    });
  }

  const busy = pending || paying;
  const buttonLabel = busy
    ? "Placing order…"
    : checking
      ? "Checking prices…"
      : selected === "online" && quote && quote.totalPaise > 0
        ? `Pay ${formatINR(quote.totalPaise)}`
        : "Place order";
  const itemCount = bag.items.reduce((n, i) => n + i.qty, 0);

  const textField = (
    field: Exclude<AddressField, "state">,
    label: string,
    opts: { autoComplete: string; optional?: boolean; placeholder?: string; inputMode?: "numeric" | "tel"; maxLength: number; hint?: string }
  ) => {
    const error = fieldError(field);
    const id = `ship-${field}`;
    return (
      <AppField label={label} htmlFor={id} optional={opts.optional} hint={opts.hint} error={error}>
        <input
          id={id}
          name={id}
          type={field === "phone" ? "tel" : "text"}
          inputMode={opts.inputMode}
          autoComplete={opts.autoComplete}
          maxLength={opts.maxLength}
          placeholder={opts.placeholder}
          value={address[field]}
          required={!opts.optional}
          aria-invalid={error ? true : undefined}
          aria-describedby={fieldDescribedBy(id, { hint: opts.hint, error })}
          onChange={(e) => setField(field, field === "pincode" ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value)}
          onBlur={() => setTouched((v) => ({ ...v, [field]: true }))}
          className={inputClass("daily", field === "pincode" || field === "phone" ? "tabular-nums" : undefined)}
        />
      </AppField>
    );
  };
  const stateError = fieldError("state");
  const couponApplied = !!couponCode && !!coupon?.applied && coupon.code === couponCode;

  const summary = quote ? (
    <SummaryList
      className={cn("transition-opacity duration-150", checking && "opacity-60")}
      lines={[
        { label: `Items (${quote.itemCount})`, paise: quote.subtotalPaise },
        ...(quote.discountPaise > 0 ? [{ label: `Coupon${quote.coupon?.applied ? ` ${quote.coupon.code}` : ""}`, paise: -quote.discountPaise }] : []),
        { label: shipping?.resolved ? "Delivery" : "Delivery (before PIN code)", paise: quote.deliveryFeePaise, freeLabel: "Free" },
      ]}
      totalPaise={quote.totalPaise}
      note={[
        quote.freeDeliveryGapPaise != null && quote.freeDeliveryGapPaise > 0 ? `Add ${formatINR(quote.freeDeliveryGapPaise)} more for free delivery.` : null,
        "Prices include GST.",
      ]
        .filter(Boolean)
        .join(" ")}
    />
  ) : quoteState.status === "error" ? (
    <Notice kind="bad" title="Could not check prices" action={<AppButton variant="secondary" size="sm" icon={RefreshCw} onClick={() => setRetry((n) => n + 1)}>Try again</AppButton>}>
      {quoteState.error}
    </Notice>
  ) : (
    <div className="h-32 animate-pulse rounded-ui-card bg-sunken motion-reduce:animate-none" aria-hidden="true" />
  );

  const payButton = (
    <AppButton variant={primary ? "primary" : "secondary"} block={!primary} disabled={!canPlace} pending={busy} onClick={submit} className={primary ? "shrink-0" : undefined}>
      {primary ? buttonLabel : busy || checking ? buttonLabel : `Check out RUXs Store · ${quote ? formatINR(quote.totalPaise) : "…"}`}
    </AppButton>
  );

  return (
    <Section title="RUXs Store" lead="Kits and toys · shipped by RUXs" href="/app/kids/shop" linkLabel="Add items">
      <div className="space-y-6">
        <div className="space-y-3">
          {checking && (
            <p className={cn("text-ui-caption", t.muted)} role="status">
              Checking prices and stock…
            </p>
          )}
          {quote?.changed && (
            <Notice kind="warn" title="Your bag was updated">
              Prices and stock changed since you added these. Check the items below.
            </Notice>
          )}
          <ListGroup label="Items from the RUXs Store">
            {bag.items.map((item) => {
              const line = lineById.get(item.productId);
              const excluded = !!line && line.qty === 0;
              const price = line?.unitPricePaise ?? item.unitPricePaise;
              const max = line?.stock.maxQty ?? item.maxQty;
              return (
                <li key={item.productId} className="flex gap-3 px-4 py-3">
                  <Link href={`/app/kids/shop/p/${item.slug}`} className={cn("shrink-0 self-start rounded-ui-control", t.focus)}>
                    <Thumb size="md" className={cn(excluded && "opacity-50")} cover={<StoreProductImage src={item.image} alt="" hint={item.name} className="h-full w-full" />} />
                    <span className="sr-only">{item.name}</span>
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className={cn("line-clamp-2 text-ui-body font-semibold", excluded ? t.muted : t.ink)}>{item.name}</p>
                      <p className={cn("shrink-0 text-ui-body font-semibold tabular-nums", excluded ? cn(t.muted, "line-through") : t.ink)}>{formatINR(price * item.qty)}</p>
                    </div>
                    <p className={cn("text-ui-caption tabular-nums", t.muted)}>{formatINR(price)} each</p>
                    {line?.issue && <p className={cn("mt-1 text-ui-caption font-medium", excluded ? "text-bad" : "text-warn")}>{ISSUE_TEXT[line.issue]}</p>}
                    <div className="mt-2">
                      {excluded ? (
                        <AppButton variant="danger" size="sm" icon={Trash2} onClick={() => bagActions.remove(item.productId)}>
                          Remove
                        </AppButton>
                      ) : (
                        <QuantityStepper value={item.qty} max={max} label={item.name} onChange={(n) => bagActions.setQty(item.productId, n)} />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ListGroup>
        </div>

        <Section title="Where" level={3} id="bag-where">
          {editAddress ? (
            <div ref={formRef} className="space-y-4">
              {textField("name", "Receiver's name", { autoComplete: "name", maxLength: 80 })}
              {textField("phone", "Mobile number", { autoComplete: "tel-national", inputMode: "tel", maxLength: 16, hint: "10 digits. We call only about this delivery." })}
              {textField("line1", "House or flat, street", { autoComplete: "address-line1", maxLength: 120 })}
              {textField("line2", "Area or locality", { autoComplete: "address-line2", maxLength: 120, optional: true })}
              {textField("landmark", "Landmark", { autoComplete: "off", maxLength: 80, optional: true, placeholder: "Near…" })}
              <div className="grid grid-cols-2 gap-3">
                {textField("pincode", "PIN code", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6 })}
                {textField("city", "City", { autoComplete: "address-level2", maxLength: 60 })}
              </div>
              <AppField label="State or union territory" htmlFor="ship-state" error={stateError}>
                <select
                  id="ship-state"
                  name="ship-state"
                  autoComplete="address-level1"
                  required
                  value={address.state}
                  aria-invalid={stateError ? true : undefined}
                  aria-describedby={fieldDescribedBy("ship-state", { error: stateError })}
                  onChange={(e) => {
                    setField("state", e.target.value);
                    setTouched((v) => ({ ...v, state: true }));
                  }}
                  onBlur={() => setTouched((v) => ({ ...v, state: true }))}
                  className={inputClass("daily", cn("pr-8", !address.state && t.muted))}
                >
                  <option value="">Choose a state</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </AppField>
            </div>
          ) : (
            <ListGroup label="Delivery address">
              <li className="flex min-h-14 items-center gap-3 px-4 py-3">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control", t.iconWell)} aria-hidden="true">
                  <MapPin className="h-5 w-5" strokeWidth={1.9} />
                </span>
                <p className="min-w-0 flex-1 break-words">
                  <span className={cn("block text-ui-body font-semibold", t.ink)}>{address.name}</span>
                  <span className={cn("block text-ui-caption", t.muted)}>{[address.line1, address.line2, address.city, address.pincode].filter(Boolean).join(", ")}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setEditAddress(true)}
                  aria-label="Change delivery address"
                  className={cn("-mr-2 inline-flex min-h-11 shrink-0 items-center rounded-ui-control px-2 text-ui-body font-semibold hover:underline underline-offset-4", t.link, t.focus)}
                >
                  Change
                </button>
              </li>
            </ListGroup>
          )}

          <div role="status">
            {geofence && delivery && !delivery.serviceable && delivery.message ? (
              <Notice
                kind="bad"
                title="Out of the delivery area"
                action={
                  <Link href="/app/account?next=/app/cart" className={cn("inline-flex min-h-11 items-center rounded-ui-control text-ui-body font-semibold underline underline-offset-4", t.link, t.focus)}>
                    {hasProfile ? "Change saved location" : "Add your location"}
                  </Link>
                }
              >
                {delivery.message}
              </Notice>
            ) : (
              <p className="flex items-start gap-3 py-1">
                <Truck className={cn("mt-0.5 h-5 w-5 shrink-0", shipping?.resolved && fresh ? "text-good" : t.muted)} aria-hidden="true" />
                {shipping?.resolved && fresh ? (
                  <span className="min-w-0">
                    <span className={cn("block text-ui-body font-semibold", t.ink)}>
                      {shipping.etaMaxDays <= 0 ? "Arrives the day it is sent" : `Arrives in ${shipping.etaLabel}`}
                      <span className={cn("font-normal", t.muted)}> to {shipping.pincode}</span>
                    </span>
                    <span className={cn("block text-ui-caption", t.muted)}>
                      {quote && quote.deliveryFeePaise === 0 ? "Free delivery" : `Delivery ${formatINR(quote?.deliveryFeePaise ?? shipping.feePaise)}`}
                      {" · "}
                      {quote?.paymentModes.includes("cod") ? "Pay on delivery available" : "Online payment only"}
                    </span>
                  </span>
                ) : (
                  <span className={cn("text-ui-body", t.muted)}>{pin && checking ? "Checking delivery to your PIN code…" : "Enter your PIN code to see the delivery time and charge."}</span>
                )}
              </p>
            )}
          </div>

          <details className="group">
            <summary className={SUMMARY}>
              <span className="flex-1">{notes ? "Delivery note added" : "Add a delivery note"}</span>
              <ChevronDown className={cn("h-5 w-5 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none", t.chevron)} aria-hidden="true" />
            </summary>
            <div className="pt-2">
              <label htmlFor="bag-notes" className="sr-only">
                Note for delivery (optional)
              </label>
              <input id="bag-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Gate number, best time to call…" className={inputClass()} />
            </div>
          </details>
        </Section>

        <Section title="Coupon" level={3} hideTitle id="bag-coupon-title">
          <details className="group" open={couponCode ? true : undefined}>
            <summary className={SUMMARY}>
              <span className="flex-1">{couponApplied ? `Coupon ${coupon!.code} applied` : "Have a coupon?"}</span>
              <ChevronDown className={cn("h-5 w-5 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none", t.chevron)} aria-hidden="true" />
            </summary>
            {couponApplied ? (
              <div className="mt-2 flex items-center gap-3" role="status">
                <Check className="h-5 w-5 shrink-0 text-good" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-ui-body font-semibold", t.ink)}>
                    <span className="tabular-nums">{coupon!.code}</span> applied. You save {formatINR(coupon!.discountPaise)}.
                  </p>
                  {coupon!.description && <p className={cn("text-ui-caption", t.muted)}>{coupon!.description}</p>}
                </div>
                <AppButton variant="quiet" size="sm" icon={X} onClick={removeCoupon}>
                  Remove
                </AppButton>
              </div>
            ) : (
              <form
                className="mt-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  applyCoupon();
                }}
              >
                <label htmlFor="bag-coupon-code" className="sr-only">
                  Coupon code
                </label>
                <div className="flex gap-3">
                  <input
                    id="bag-coupon-code"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    maxLength={24}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder="Enter code"
                    aria-describedby={couponCode ? "bag-coupon-note" : undefined}
                    aria-invalid={couponCode && coupon && !coupon.applied ? true : undefined}
                    className={inputClass("daily", "flex-1 tabular-nums")}
                  />
                  <AppButton type="submit" variant="secondary" disabled={!couponInput.trim() || (!!couponCode && checking)} className="shrink-0">
                    Apply
                  </AppButton>
                </div>
                {couponCode && (
                  <div id="bag-coupon-note" className="mt-2 flex items-center justify-between gap-3">
                    {!coupon || coupon.code !== couponCode || checking ? (
                      <p className={cn("text-ui-caption", t.muted)} role="status">
                        Checking {couponCode}…
                      </p>
                    ) : (
                      <p className="text-ui-caption font-medium text-bad" role="alert">
                        {coupon.message ?? "That code cannot be used on this order"}
                      </p>
                    )}
                    <AppButton variant="quiet" size="sm" onClick={removeCoupon}>
                      Clear
                    </AppButton>
                  </div>
                )}
              </form>
            )}
          </details>
        </Section>

        <Section title="How to pay" level={3} id="bag-how-to-pay">
          {quote && modes.length === 0 ? (
            <p className={cn("text-ui-body", t.muted)}>No payment option is available for this order right now.</p>
          ) : (
            <fieldset className="space-y-3" disabled={!quote}>
              <legend className="sr-only">How to pay for the RUXs Store order</legend>
              {(quote ? modes : (["online", "cod"] as StorePaymentMode[])).map((m) => (
                <ChoiceCard
                  key={m}
                  name="store-payment"
                  value={m}
                  title={m === "online" ? "Pay online" : "Pay on delivery"}
                  sub={m === "online" ? "UPI, cards or netbanking" : "Cash or UPI when it arrives"}
                  checked={selected === m}
                  onChange={() => setMode(m)}
                />
              ))}
            </fieldset>
          )}
          {quote && quote.settings.codEnabled && !quote.paymentModes.includes("cod") && (
            <p className={cn("text-ui-caption", t.muted)}>
              {shipping?.resolved && !shipping.codAllowed
                ? "Pay on delivery is not available for this PIN code."
                : quote.settings.codMaxPaise != null
                  ? `Pay on delivery is available for orders up to ${formatINR(quote.settings.codMaxPaise)}.`
                  : "Pay on delivery is not available for this order."}
            </p>
          )}
        </Section>

        {summary}

        {otherBlockers.length > 0 && (
          <Notice kind="warn" title="Before you can order">
            <ul className="space-y-1">
              {otherBlockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Notice>
        )}

        {!primary && payButton}
      </div>

      {primary && (
        <StickyActionBar>
          <ActionSummary caption={`${itemCount} ${itemCount === 1 ? "item" : "items"} · to pay`} value={quote ? formatINR(quote.totalPaise) : "…"} />
          {payButton}
        </StickyActionBar>
      )}
    </Section>
  );
}
