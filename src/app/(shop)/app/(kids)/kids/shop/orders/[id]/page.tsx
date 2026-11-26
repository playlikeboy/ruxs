import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Check, ChevronDown, PenLine, Star } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { getMyStoreOrder } from "@/features/store/queries";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { ListGroup } from "@/components/app-ui/list-row";
import { Pill, type PillTone } from "@/components/app-ui/pill";
import { StoreProductImage } from "@/features/store/components/store-product-card";
import { StoreStatusPill, paymentLine } from "@/features/store/components/store-status";
import { CancelStoreOrderButton, PayStoreOrderButton, RequestReturnForm } from "@/features/store/components/store-order-actions";
import type { StoreReturnStatus } from "@/features/store/types";
import { formatINR } from "@/core/money";

export const metadata: Metadata = { title: "Store order · RUXs Kids" };

const IST = "Asia/Kolkata";
const dateTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: IST });
const timeOnly = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST });

const dateOnly = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST });

/** Return status as word plus colour, and what happens next. */
const RETURN_TONE: Record<StoreReturnStatus, PillTone> = {
  requested: "warn",
  approved: "info",
  received: "info",
  refunded: "good",
  rejected: "bad",
};
const RETURN_NEXT: Record<StoreReturnStatus, string> = {
  requested: "RUXs is reviewing your request. The answer shows here.",
  approved: "Your return is approved. Keep everything in its box; RUXs will contact you with the next steps.",
  received: "RUXs has the items back. Your refund is being processed.",
  refunded: "Your refund has been sent.",
  rejected: "RUXs could not accept this return.",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const card = "rounded-[20px] border border-kids-ink/10 bg-white";

/** A disclosure row inside a ListGroup (native details, works without JS). */
function DetailsRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <ChevronDown className="h-5 w-5 shrink-0 text-kids-ink/40 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="space-y-1 break-words px-4 pb-4 text-[15px] leading-relaxed text-kids-ink/75">{children}</div>
      </details>
    </li>
  );
}

const HEADLINE: Record<string, string> = {
  awaiting_payment: "Waiting for payment",
  placed: "Order placed",
  packed: "Packed and ready",
  out_for_delivery: "On the way",
  delivered: "Delivered",
  cancelled: "Order cancelled",
  returned: "Order returned",
};

export default async function StoreOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const order = await getMyStoreOrder(id);
  if (!order) notFound();

  const ended = order.status === "cancelled" || order.status === "returned";
  const awaiting = order.status === "awaiting_payment";
  const paid = order.paymentStatus === "paid";
  const endedAt = order.status === "cancelled" ? order.cancelledAt : order.status === "returned" ? order.returnedAt : null;

  return (
    <>
      <StoreBar title={`Order ${order.orderNumber}`} back="/app/kids/shop/orders" backLabel="Back to orders" titleIsHeading={false} />
      <div className="space-y-6 pt-4">
        <header>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-kids text-[22px] font-semibold leading-tight">{HEADLINE[order.status] ?? order.statusLabel}</h1>
            <StoreStatusPill status={order.status} label={order.statusLabel} />
          </div>
          <p className="mt-1 text-[13px] tabular-nums text-kids-ink/75">
            {order.orderNumber} · Ordered <time dateTime={order.createdAt.toISOString()}>{dateTime.format(order.createdAt)}</time>
          </p>
        </header>

        {awaiting && (
          <section aria-label="Payment" className="space-y-3">
            {order.canPay && order.payBy ? (
              <>
                <p className="text-[15px] font-medium text-warn">
                  Items held until <time dateTime={order.payBy.toISOString()}>{timeOnly.format(order.payBy)}</time>. Pay before then to place the order.
                </p>
                <PayStoreOrderButton orderId={order.id} />
              </>
            ) : (
              <p className="text-[15px] font-medium text-bad">The hold has ended. This order will be cancelled shortly.</p>
            )}
          </section>
        )}

        {ended && (
          <section aria-label="Order ended" className="space-y-1 text-[15px]">
            {endedAt && (
              <p className="text-kids-ink/75">
                {order.status === "cancelled" ? "Cancelled" : "Returned"} <time dateTime={endedAt.toISOString()}>{dateTime.format(endedAt)}</time>
              </p>
            )}
            {order.cancelReason && <p className="text-kids-ink/75">{order.cancelReason}</p>}
            {order.paymentStatus === "refund_due" && <p className="font-medium">Your refund is being processed.</p>}
            {order.paymentStatus === "refunded" && <p className="font-medium text-good">Refunded.</p>}
          </section>
        )}

        {!ended && !awaiting && (
          <section className={`${card} p-4`} aria-labelledby="order-progress">
            <h2 id="order-progress" className="font-kids text-[17px] font-semibold">
              Progress
            </h2>
            <ol className="mt-3">
              {order.timeline.map((step, i) => {
                const last = i === order.timeline.length - 1;
                const current = step.done && (last || !order.timeline[i + 1]?.done);
                return (
                  <li key={step.status} className="relative flex gap-3 pb-4 last:pb-0" aria-current={current ? "step" : undefined}>
                    {!last && (
                      <span
                        aria-hidden="true"
                        className={cn("absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5", order.timeline[i + 1]?.done ? "bg-good" : "bg-kids-ink/15")}
                      />
                    )}
                    <span
                      className={cn(
                        "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                        step.done ? "border-good bg-good text-white" : "border-kids-ink/20 bg-white"
                      )}
                      aria-hidden="true"
                    >
                      {step.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <p className={cn("text-[15px]", step.done ? "font-semibold" : "text-kids-ink/75")}>
                        {step.label}
                        <span className="sr-only">{step.done ? ", done" : ", not yet"}</span>
                      </p>
                      {step.at && (
                        <p className="text-[13px] text-kids-ink/75">
                          <time dateTime={step.at.toISOString()}>{dateTime.format(step.at)}</time>
                        </p>
                      )}
                      {step.status === "out_for_delivery" && step.done && order.trackingNumber && (
                        <p className="mt-0.5 break-words text-[13px] text-kids-ink/75">
                          Tracking <span className="select-all font-semibold tabular-nums text-kids-ink">{order.trackingNumber}</span>
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            {(order.status === "placed" || order.status === "packed" || order.status === "out_for_delivery") && order.etaLabel && (
              <p className="mt-3 text-[13px] text-kids-ink/75">
                {order.etaMaxDays != null && order.etaMaxDays <= 0
                  ? "It arrives the day it is sent."
                  : order.status === "out_for_delivery"
                    ? `It usually arrives ${order.etaLabel} after it is sent.`
                    : `Once sent, it arrives in ${order.etaLabel}.`}
              </p>
            )}
          </section>
        )}

        <section className={`${card} p-4`} aria-labelledby="order-items">
          <h2 id="order-items" className="font-kids text-[17px] font-semibold">
            Items
          </h2>
          <ul role="list" className="mt-2 divide-y divide-kids-ink/10">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <StoreProductImage src={item.image} alt="" className="h-12 w-12 shrink-0 rounded-control" />
                <div className="min-w-0 flex-1">
                  {item.productSlug ? (
                    <Link
                      href={`/app/kids/shop/p/${item.productSlug}`}
                      className="line-clamp-2 text-[15px] font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-kids-ink"
                    >
                      {item.name}
                    </Link>
                  ) : (
                    <p className="line-clamp-2 text-[15px] font-semibold">{item.name}</p>
                  )}
                  <p className="text-[13px] tabular-nums text-kids-ink/75">
                    {item.qty} × {formatINR(item.unitPricePaise)}
                  </p>
                  {item.myRating != null ? (
                    <p className="mt-1 flex items-center gap-1 text-[13px] text-kids-ink/75">
                      <Star className="h-3.5 w-3.5 fill-kids-sunny text-warn" aria-hidden="true" />
                      You rated this {item.myRating} out of 5
                    </p>
                  ) : (
                    item.canReview &&
                    item.productSlug && (
                      <Link
                        href={`/app/kids/shop/p/${item.productSlug}#reviews`}
                        className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full text-[15px] font-semibold text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <PenLine className="h-4 w-4" aria-hidden="true" /> Write a review
                      </Link>
                    )
                  )}
                </div>
                <span className="shrink-0 text-[15px] font-bold tabular-nums">{formatINR(item.lineTotalPaise)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-1.5 border-t border-kids-ink/10 pt-3 text-[15px]">
            <div className="flex justify-between gap-3">
              <dt className="text-kids-ink/75">Items</dt>
              <dd className="tabular-nums">{formatINR(order.subtotalPaise)}</dd>
            </div>
            {order.discountPaise > 0 && (
              <div className="flex justify-between gap-3 font-medium text-good">
                <dt>Coupon{order.couponCode ? ` ${order.couponCode}` : ""}</dt>
                <dd className="tabular-nums">−{formatINR(order.discountPaise)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-kids-ink/75">Delivery</dt>
              <dd className="tabular-nums">{order.deliveryFeePaise === 0 ? "Free" : formatINR(order.deliveryFeePaise)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-[17px] font-bold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatINR(order.totalPaise)}</dd>
            </div>
          </dl>
        </section>

        <ListGroup label="Order details" tone="kids">
          <DetailsRow title={order.status === "delivered" ? "Delivered to" : "Delivery address"}>
            <p className="font-semibold text-kids-ink">{order.customerName}</p>
            <p>{order.address}</p>
            <p className="tabular-nums">{order.phone}</p>
            {order.notes && <p>Note: {order.notes}</p>}
          </DetailsRow>
          <DetailsRow title="Payment">
            <p>{paymentLine(order.paymentMode, order.paymentStatus)}</p>
          </DetailsRow>
        </ListGroup>

        {(order.returnRequest || order.canRequestReturn) && (
          <section aria-labelledby="order-return" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="order-return" className="font-kids text-[17px] font-semibold">
                Return
              </h2>
              {order.returnRequest && <Pill tone={RETURN_TONE[order.returnRequest.status]}>{order.returnRequest.statusLabel}</Pill>}
            </div>
            {order.returnRequest && (
              <div className="space-y-1 text-[15px] text-kids-ink/75">
                <p>{RETURN_NEXT[order.returnRequest.status]}</p>
                {order.returnRequest.note && (
                  <p className="break-words">
                    <span className="font-semibold text-kids-ink">From RUXs: </span>
                    {order.returnRequest.note}
                  </p>
                )}
                <p className="break-words">
                  <span className="font-semibold text-kids-ink">Your reason: </span>
                  {order.returnRequest.reason}
                </p>
                <p className="text-[13px]">
                  Requested <time dateTime={order.returnRequest.createdAt.toISOString()}>{dateTime.format(order.returnRequest.createdAt)}</time>
                  {order.returnRequest.updatedAt.getTime() !== order.returnRequest.createdAt.getTime() && (
                    <>
                      {" · updated "}
                      <time dateTime={order.returnRequest.updatedAt.toISOString()}>{dateTime.format(order.returnRequest.updatedAt)}</time>
                    </>
                  )}
                </p>
              </div>
            )}
            {order.canRequestReturn && (
              <>
                {order.returnUntil && (
                  <p className="text-[13px] text-kids-ink/75">
                    {order.returnRequest ? "You can send a new request" : "You can ask to return this order"} until{" "}
                    <time dateTime={order.returnUntil.toISOString()}>{dateOnly.format(order.returnUntil)}</time>.
                  </p>
                )}
                <RequestReturnForm orderId={order.id} />
              </>
            )}
          </section>
        )}

        {order.canCancel && (
          <div className="space-y-1.5">
            <CancelStoreOrderButton orderId={order.id} paid={paid} />
            <p className="text-center text-[13px] text-kids-ink/75">You can cancel until the order is packed.</p>
          </div>
        )}
      </div>
    </>
  );
}
