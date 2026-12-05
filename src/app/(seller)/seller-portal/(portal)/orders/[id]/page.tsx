import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, FileText, ImageOff, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { formatINR } from "@/core/money";
import { codRiskReason, storeOrderWait, waitLabel } from "@/core/store-ops";
import { buildOrderTimeline, extraCapturedPaise, type TimelineTone } from "@/features/store/order-timeline";
import { requireSeller } from "@/features/store/seller-auth";
import { getAdminStoreOrder } from "@/features/store/queries";
import { getSellerCustomer, getSellerOrderActivity } from "@/features/store/seller-orders";
import { OrderNoteForm, StoreOrderActions, StoreOrderDetailsForm } from "@/features/store/seller-components/order-controls";
import { OrderForwardPanel, PartnerUpdateForm } from "@/features/store/seller-components/order-forward";
import { ReturnActions } from "@/features/store/seller-components/return-actions";
import { PAGE, PageHeader, Panel, panelLink } from "@/features/store/seller-components/seller-ui";
import { CodRiskBadge, ReturnBadge, StorePaymentBadge, StoreStatusBadge, istDateTime } from "@/features/store/seller-components/store-labels";

export const metadata = { title: "Order" };

const PAYMENT_STATUS_TEXT: Record<string, string> = { created: "Started, not paid", paid: "Paid", failed: "Failed" };
const DOT: Record<TimelineTone, string> = { neutral: "bg-muted", good: "bg-good", warn: "bg-warn", bad: "bg-bad" };
const WAIT_TEXT = { pack: "Waiting to be packed", dispatch: "Packed, waiting to be sent out", deliver: "On the way" } as const;

export default async function SellerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSeller();
  const { id } = await params;
  const o = await getAdminStoreOrder(id);
  if (!o) notFound();
  const [activity, customer] = await Promise.all([getSellerOrderActivity(o.id), getSellerCustomer(o.userId)]);

  const base = `/seller-portal/orders/${o.id}`;
  const mapHref = o.latitude != null && o.longitude != null ? `https://www.google.com/maps/search/?api=1&query=${o.latitude},${o.longitude}` : null;
  const r = o.adminReturn;
  const hasOpenReturn = r?.status === "requested" || r?.status === "approved";
  const wait = storeOrderWait({ status: o.status, createdAt: o.createdAt, placedAt: o.placedAt, packedAt: o.packedAt, shippedAt: o.shippedAt, etaMaxDays: o.etaMaxDays }, o.dispatchDays);
  const timeline = buildOrderTimeline({
    order: o,
    payments: o.payments,
    returnRequest: r ? { createdAt: r.createdAt, reason: r.reason } : null,
    audit: activity.audit,
    actorNames: activity.actorNames,
  }).reverse();
  const extraPaid = extraCapturedPaise(o.totalPaise, o.payments);
  const total = formatINR(o.totalPaise);
  const cod = o.paymentMode === "cod";

  // What the money is doing right now, in one sentence.
  const moneyLine =
    o.totalPaise === 0
      ? "Nothing to pay: a coupon covered the order."
      : o.paymentStatus === "refunded"
        ? cod
          ? `${total} given back by hand (recorded).`
          : `${total} refunded through Razorpay.`
        : o.paymentStatus === "refund_due"
          ? cod
            ? `${total} to give back to the household by hand, then record the refund.`
            : `${total} to refund through Razorpay.`
          : o.paymentStatus === "paid"
            ? cod
              ? `${total} collected in cash${o.deliveredAt ? ` on ${istDateTime(o.deliveredAt)}` : ""}.`
              : `${total} paid online.`
            : o.status === "cancelled" || o.status === "returned"
              ? "Nothing was collected, so there is nothing to refund."
              : cod
                ? `${total} to collect in cash at the door.`
                : "Not paid yet.";

  return (
    <div className={PAGE}>
      <PageHeader
        back={{ href: "/seller-portal/orders", label: "Orders" }}
        title={<span className="tabular-nums">{o.orderNumber}</span>}
        meta={
          <>
            <StoreStatusBadge status={o.status} />
            <StorePaymentBadge status={o.paymentStatus} mode={o.paymentMode} />
            {wait && wait.level !== "ok" && (
              <Badge tone={wait.level === "late" ? "bad" : "warn"}>{wait.level === "late" ? "Late" : "Due soon"}</Badge>
            )}
            <span className="text-xs text-muted">Ordered {istDateTime(o.createdAt)}</span>
          </>
        }
        actions={
          <>
            <ButtonLink href={`${base}/packing-slip`} variant="secondary" size="sm">
              <Printer className="h-4 w-4" aria-hidden="true" /> Packing slip
            </ButtonLink>
            <ButtonLink href={`${base}/invoice`} variant="secondary" size="sm">
              <FileText className="h-4 w-4" aria-hidden="true" /> Invoice
            </ButtonLink>
          </>
        }
      />

      <Panel id="next-h" title="Next step" padded>
        {o.status === "awaiting_payment" && o.payBy && (
          <p className="mb-3 text-sm text-warn">Waiting for online payment. Stock is held until {istDateTime(o.payBy)}, then the order cancels itself.</p>
        )}
        {wait && (
          <p className={"mb-3 text-sm " + (wait.level === "late" ? "font-semibold text-bad" : wait.level === "due" ? "font-semibold text-warn" : "text-muted")}>
            {WAIT_TEXT[wait.step]} for <span className="tabular-nums">{waitLabel(wait.hours)}</span>.{" "}
            {wait.level === "late"
              ? `${wait.step === "deliver" ? "The delivery estimate" : "The dispatch promise"} ran out on ${istDateTime(wait.dueBy)}.`
              : `${wait.step === "deliver" ? "Promised to arrive" : "Promised to leave"} by ${istDateTime(wait.dueBy)}.`}
          </p>
        )}
        {o.codToCollectPaise > 0 && o.status !== "cancelled" && o.status !== "returned" && (
          <p className="mb-3 text-sm text-ink">
            Cash to collect at the door: <span className="font-semibold tabular-nums">{formatINR(o.codToCollectPaise)}</span>
          </p>
        )}
        {hasOpenReturn && <p className="mb-3 text-sm text-ink">The household asked to return this order. Decide on the return request below.</p>}
        <StoreOrderActions
          orderId={o.id}
          orderNumber={o.orderNumber}
          nextStatuses={o.nextStatuses}
          paymentMode={o.paymentMode}
          paymentStatus={o.paymentStatus}
          totalPaise={o.totalPaise}
          canRefund={o.canRefund}
          courier={o.courier}
          trackingNumber={o.trackingNumber}
          partnerName={o.fulfilment.forwardEmailedAt ? o.fulfilment.partnerName : null}
          hasOpenReturn={hasOpenReturn}
          delivered={o.deliveredAt != null}
        />
        {o.cancelReason && (
          <p className="mt-3 break-words text-sm text-muted">
            <span className="font-semibold text-ink">Cancel reason:</span> {o.cancelReason}
          </p>
        )}
      </Panel>

      {r && (
        <Panel id="return-h" title="Return request" action={<Link href="/seller-portal/returns?status=all" className={panelLink}>All returns</Link>} padded>
          <div className="space-y-3">
            <p className="flex flex-wrap items-center gap-1.5 text-sm">
              <ReturnBadge status={r.status} />
              <span className="text-xs text-muted">Asked {istDateTime(r.createdAt)}</span>
            </p>
            <p className="break-words text-sm text-ink">
              <span className="font-semibold">Household&apos;s reason:</span> {r.reason}
            </p>
            {r.adminNote && (
              <p className="break-words text-sm text-muted">
                <span className="font-semibold text-ink">Our note:</span> {r.adminNote}
              </p>
            )}
            <ReturnActions ret={r} />
          </div>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* First in the markup so a phone shows the address and the money before the long forms. */}
        <aside className="space-y-6 lg:order-2">
          <Panel id="cust-h" title="Deliver to" padded>
            <p className="text-sm font-semibold text-ink">{o.customerName}</p>
            <p className="text-sm">
              <a href={`tel:${o.phone}`} className="inline-flex min-h-9 items-center tabular-nums text-accent hover:underline">
                {o.phone}
              </a>
            </p>
            {o.email && <p className="break-all text-sm text-muted">{o.email}</p>}
            {o.shipTo ? (
              <address className="mt-2 break-words text-sm not-italic text-ink">
                {o.shipTo.line1}
                {o.shipTo.line2 && <><br />{o.shipTo.line2}</>}
                {o.shipTo.landmark && <><br />Near {o.shipTo.landmark}</>}
                <br />
                {o.shipTo.city}, {o.shipTo.state} <span className="tabular-nums">{o.shipTo.pincode}</span>
              </address>
            ) : (
              <p className="mt-2 whitespace-pre-line break-words text-sm text-ink">{o.address}</p>
            )}
            {o.etaLabel && <p className="mt-2 text-xs text-muted">Promised delivery: {o.etaLabel} after dispatch</p>}
            {mapHref && (
              <a href={mapHref} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-accent hover:underline">
                Open pin in Maps <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
            {o.notes && (
              <p className="mt-3 break-words rounded-[10px] bg-app-canvas px-3 py-2 text-sm text-ink">
                <span className="font-semibold">Household note:</span> {o.notes}
              </p>
            )}
            {customer && (
              <div className="mt-3 border-t border-line pt-3 text-sm">
                <p className="flex flex-wrap items-center gap-1.5 text-ink">
                  <span>
                    <span className="font-semibold tabular-nums">{customer.allOrders}</span> {customer.allOrders === 1 ? "order" : "orders"} so far ·{" "}
                    <span className="font-semibold tabular-nums">{formatINR(customer.spentPaise)}</span> booked
                  </span>
                  <CodRiskBadge risk={customer.codRisk} />
                </p>
                {customer.codRisk !== "none" && <p className="mt-1 text-xs text-muted">{codRiskReason(customer.cod)}.</p>}
                <Link href={`/seller-portal/customers/${encodeURIComponent(customer.userId)}`} className={`mt-1 inline-flex min-h-9 items-center ${panelLink}`}>
                  Customer history
                </Link>
              </div>
            )}
          </Panel>

          <Panel id="pay-h" title="Payment" padded>
            <p className="text-sm font-medium text-ink">{cod ? "Cash on delivery" : "Online (Razorpay)"}</p>
            <p className="mt-0.5 text-sm text-ink">{moneyLine}</p>
            {extraPaid > 0 && (
              <p role="alert" className="mt-3 rounded-[10px] bg-blush px-3 py-2 text-sm font-medium text-bad">
                The household paid more than once: {formatINR(extraPaid)} is held beyond the order total. Refund the extra payment from the Razorpay dashboard.
              </p>
            )}
            {o.payments.length > 0 && (
              <ul className="mt-3 space-y-2 border-t border-line pt-3">
                {o.payments.map((p) => (
                  <li key={p.id} className="text-sm">
                    <div className="flex justify-between gap-2">
                      <span className={p.status === "paid" ? "font-semibold text-good" : p.status === "failed" ? "font-semibold text-bad" : "font-semibold text-warn"}>
                        {PAYMENT_STATUS_TEXT[p.status] ?? p.status}
                        {p.refundId ? " · Refunded" : ""}
                      </span>
                      <span className="tabular-nums text-ink">{formatINR(p.amountPaise)}</span>
                    </div>
                    <p className="break-all text-xs text-muted">
                      {p.razorpayPaymentId ?? p.razorpayOrderId} · {istDateTime(p.paidAt ?? p.createdAt)}
                    </p>
                    {p.failureReason && <p className="break-words text-xs text-bad">{p.failureReason}</p>}
                    {p.refundId && (
                      <p className="break-all text-xs text-muted">
                        Refund {p.refundId} · {istDateTime(p.refundedAt)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>

        <div className="min-w-0 space-y-6 lg:order-1">
          <Panel id="items-h" title={<>Items <span className="tabular-nums text-muted">({o.itemCount})</span></>}>
            <ul className="divide-y divide-line">
              {o.items.map((it) => (
                <li key={it.id} className="flex items-center gap-3 px-4 py-3">
                  {it.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- admin uploads from any host
                    <img src={it.image} alt="" className="h-12 w-12 shrink-0 rounded-[10px] border border-line object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-app-canvas text-muted" aria-hidden="true">
                      <ImageOff className="h-4 w-4" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <Link href={`/seller-portal/products/${it.productId}`} className="block truncate text-sm font-medium text-ink hover:text-accent hover:underline">
                      {it.name}
                    </Link>
                    <span className="block text-xs tabular-nums text-muted">
                      {formatINR(it.unitPricePaise)} × {it.qty}
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-ink">{formatINR(it.lineTotalPaise)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-1 border-t border-line px-4 py-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums text-ink">{formatINR(o.subtotalPaise)}</dd>
              </div>
              {o.discountPaise > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">
                    Coupon{o.couponCode ? <> <span className="font-mono font-semibold text-ink">{o.couponCode}</span></> : null}
                  </dt>
                  <dd className="tabular-nums text-good">−{formatINR(o.discountPaise)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted">Delivery{o.zoneName ? ` · ${o.zoneName}` : ""}</dt>
                <dd className="tabular-nums text-ink">{o.deliveryFeePaise === 0 ? "Free" : formatINR(o.deliveryFeePaise)}</dd>
              </div>
              <div className="flex justify-between pt-1 text-base">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-bold tabular-nums text-ink">{total}</dd>
              </div>
            </dl>
          </Panel>

          <Panel id="fwd-h" title="Fulfilment partner" note="Internal. The household only sees Shipped by RUXs." padded>
            <OrderForwardPanel key={`${o.fulfilment.partnerId}:${o.fulfilment.forwardEmailedAt?.toISOString()}`} orderId={o.id} fulfilment={o.fulfilment} />
            {o.fulfilment.partnerId && (
              <div className="mt-5 border-t border-line pt-4">
                <PartnerUpdateForm
                  key={o.updatedAt.toISOString()}
                  orderId={o.id}
                  partnerRef={o.fulfilment.partnerRef}
                  partnerStatusNote={o.fulfilment.partnerStatusNote}
                  courier={o.courier}
                  trackingNumber={o.trackingNumber}
                />
              </div>
            )}
          </Panel>

          <Panel id="ship-h" title="Courier, tracking and pinned note" note="The household sees the tracking number, never the courier name." padded>
            <StoreOrderDetailsForm key={o.updatedAt.toISOString()} orderId={o.id} courier={o.courier} trackingNumber={o.trackingNumber} adminNote={o.adminNote} />
          </Panel>

          <Panel id="time-h" title="History" note="Newest first, India time. Status changes, payments, partner hand-offs and team notes.">
            <div className="border-b border-line p-4">
              <OrderNoteForm orderId={o.id} />
            </div>
            <ol className="divide-y divide-line">
              {timeline.map((e) => (
                <li key={e.key} className="flex gap-3 px-4 py-3">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[e.tone]}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className={"text-sm font-medium " + (e.tone === "bad" ? "text-bad" : "text-ink")}>{e.title}</p>
                      <p className="text-xs tabular-nums text-muted">{istDateTime(e.at)}</p>
                    </div>
                    {e.detail && <p className="mt-0.5 whitespace-pre-line break-words text-sm text-ink">{e.detail}</p>}
                    {e.actor && <p className="mt-0.5 text-xs text-muted">By {e.actor === "Household" ? "the household" : e.actor === "System" ? "the system" : e.actor}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
