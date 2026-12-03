import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreditCard, LifeBuoy, MapPin, Phone } from "lucide-react";
import { getMyStoreOrder } from "@/features/store/queries";
import { StoreProductImage } from "@/features/store/components/store-product-card";
import { StoreStatusPill, paymentLine } from "@/features/store/components/store-status";
import { CancelStoreOrderButton, PayStoreOrderButton, RequestReturnForm } from "@/features/store/components/store-order-actions";
import { ActivityScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Notice } from "@/components/app-ui/notice";
import { Pill, type PillTone } from "@/components/app-ui/pill";
import { StatusSteps } from "@/components/app-ui/status-steps";
import { SummaryList } from "@/components/app-ui/fact-list";
import { Thumb } from "@/components/app-ui/thumb";
import { formatINR } from "@/core/money";
import type { StoreReturnStatus } from "@/features/store/types";

export const metadata: Metadata = { title: "RUXs Store order" };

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

/** One RUXs Store order: Activity (record). Status, items, receipt, delivery, then actions and help. */
export default async function StoreOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const order = await getMyStoreOrder(id);
  if (!order) notFound();

  const ended = order.status === "cancelled" || order.status === "returned";
  const awaiting = order.status === "awaiting_payment";
  const paid = order.paymentStatus === "paid";
  const endedAt = order.status === "cancelled" ? order.cancelledAt : order.status === "returned" ? order.returnedAt : null;
  const doneSteps = order.timeline.filter((s) => s.done).length;
  // The latest step reached is "current" (e.g. Out for delivery); a delivered order has every step done.
  const currentStep = order.status === "delivered" ? order.timeline.length : Math.max(0, doneSteps - 1);
  const moving = order.status === "placed" || order.status === "packed" || order.status === "out_for_delivery";
  const etaLine =
    moving && order.etaLabel
      ? order.etaMaxDays != null && order.etaMaxDays <= 0
        ? "It arrives the day it is sent."
        : order.status === "out_for_delivery"
          ? `It usually arrives ${order.etaLabel} after it is sent.`
          : `Once sent, it arrives in ${order.etaLabel}.`
      : null;
  const refundLine = order.paymentStatus === "refund_due" ? "Your refund is being processed." : order.paymentStatus === "refunded" ? "Refunded." : null;

  return (
    <ActivityScreen
      header={
        <ScreenHeader
          title={`Order ${order.orderNumber}`}
          subtitle={`Ordered ${dateTime.format(order.createdAt)}`}
          back="/app/kids/shop/orders"
          backLabel="Back to RUXs Store orders"
        />
      }
    >
      <Section title="Status" hideTitle>
        <div className="space-y-4">
          <StoreStatusPill status={order.status} label={order.statusLabel} />

          {awaiting &&
            (order.canPay && order.payBy ? (
              <Notice kind="warn" title="Waiting for payment" action={<PayStoreOrderButton orderId={order.id} />}>
                Items held until <time dateTime={order.payBy.toISOString()}>{timeOnly.format(order.payBy)}</time>. Pay before then to place the order.
              </Notice>
            ) : (
              <Notice kind="bad" title="The hold has ended">
                This order will be cancelled shortly.
              </Notice>
            ))}

          {ended && (
            <Notice kind={order.status === "cancelled" ? "warn" : "info"} title={order.status === "cancelled" ? "Order cancelled" : "Order returned"}>
              {[endedAt && `${order.status === "cancelled" ? "Cancelled" : "Returned"} ${dateTime.format(endedAt)}.`, order.cancelReason, refundLine].filter(Boolean).join(" ")}
            </Notice>
          )}

          {!ended && !awaiting && (
            <div className="rounded-ui-card border border-line bg-surface p-4">
              <StatusSteps steps={order.timeline.map((s) => ({ label: s.label, when: s.at ? dateTime.format(s.at) : undefined }))} current={currentStep} />
              {(order.trackingNumber || etaLine) && (
                <div className="mt-4 space-y-1 border-t border-line pt-3 text-ui-caption text-muted">
                  {order.trackingNumber && (
                    <p className="break-words">
                      Tracking number <span className="select-all font-semibold tabular-nums text-ink">{order.trackingNumber}</span>
                    </p>
                  )}
                  {etaLine && <p>{etaLine}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </Section>

      <Section title="Items">
        <ListGroup label="Items in this order">
          {order.items.map((item) => {
            const review = item.myRating != null ? `You rated it ${item.myRating}/5` : item.canReview && item.productSlug ? "Tap to review" : null;
            return (
              <ListRow
                key={item.id}
                href={item.productSlug ? `/app/kids/shop/p/${item.productSlug}${item.canReview ? "#reviews" : ""}` : undefined}
                media={<Thumb size="md" cover={<StoreProductImage src={item.image} alt="" hint={item.name} className="h-full w-full" />} />}
                title={item.name}
                sub={[`${item.qty} × ${formatINR(item.unitPricePaise)}`, review].filter(Boolean).join(" · ")}
                trailing={<span className="text-ui-body font-semibold tabular-nums text-ink">{formatINR(item.lineTotalPaise)}</span>}
              />
            );
          })}
        </ListGroup>
        <SummaryList
          lines={[
            { label: "Items", paise: order.subtotalPaise },
            ...(order.discountPaise > 0 ? [{ label: `Coupon${order.couponCode ? ` ${order.couponCode}` : ""}`, paise: -order.discountPaise }] : []),
            { label: "Delivery", paise: order.deliveryFeePaise, freeLabel: "Free" },
          ]}
          totalPaise={order.totalPaise}
          note="Prices include GST. Shipped by RUXs."
        />
      </Section>

      <Section title={order.status === "delivered" ? "Delivered to" : "Delivery"}>
        <ListGroup label="Delivery and payment">
          <li className="flex min-h-14 items-start gap-3 px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control bg-sunken text-brand-deep" aria-hidden="true">
              <MapPin className="h-5 w-5" strokeWidth={1.9} />
            </span>
            <div className="min-w-0 flex-1 break-words">
              <p className="text-ui-body font-semibold text-ink">{order.customerName}</p>
              <p className="text-ui-caption text-muted">{order.address}</p>
              {order.notes && <p className="mt-1 text-ui-caption text-muted">Note: {order.notes}</p>}
            </div>
          </li>
          <ListRow icon={Phone} title={phoneLabel(order.phone)} sub="We call this number only about this delivery" />
          <ListRow icon={CreditCard} title={paymentLine(order.paymentMode, order.paymentStatus)} sub={`Total ${formatINR(order.totalPaise)}`} />
        </ListGroup>
      </Section>

      {(order.returnRequest || order.canRequestReturn) && (
        <Section title="Return">
          {order.returnRequest && (
            <div className="space-y-2 rounded-ui-card border border-line bg-surface p-4 text-ui-body text-ink">
              <Pill tone={RETURN_TONE[order.returnRequest.status]}>{order.returnRequest.statusLabel}</Pill>
              <p>{RETURN_NEXT[order.returnRequest.status]}</p>
              {order.returnRequest.note && (
                <p className="break-words">
                  <span className="font-semibold">From RUXs: </span>
                  {order.returnRequest.note}
                </p>
              )}
              <p className="break-words text-muted">
                <span className="font-semibold text-ink">Your reason: </span>
                {order.returnRequest.reason}
              </p>
              <p className="text-ui-caption text-muted">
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
                <p className="text-ui-caption text-muted">
                  {order.returnRequest ? "You can send a new request" : "You can ask to return this order"} until{" "}
                  <time dateTime={order.returnUntil.toISOString()}>{dateOnly.format(order.returnUntil)}</time>.
                </p>
              )}
              <RequestReturnForm orderId={order.id} />
            </>
          )}
        </Section>
      )}

      {order.canCancel && (
        <div className="space-y-2">
          <CancelStoreOrderButton orderId={order.id} paid={paid} />
          <p className="text-center text-ui-caption text-muted">You can cancel until the order is packed.</p>
        </div>
      )}

      <ListGroup label="Help">
        <ListRow icon={LifeBuoy} title="Get help with this order" sub="Write to RUXs support" href="/app/tickets" />
      </ListGroup>
    </ActivityScreen>
  );
}

/** "+919000000001" -> "+91 90000 00001"; anything else is shown as stored. */
function phoneLabel(phone: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone.replace(/\s+/g, ""));
  return m ? `+91 ${m[1]} ${m[2]}` : phone;
}
