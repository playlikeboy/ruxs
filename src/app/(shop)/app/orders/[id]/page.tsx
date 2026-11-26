import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ChevronDown, Star } from "lucide-react";
import { PriceBreakupList } from "@/features/consumer/components/price-breakup";
import { storedBreakup } from "@/core/pricing";
import { formatINR } from "@/core/money";
import { isOpenStatus, type ShopOrderStatus } from "@/core/shop";
import { SLOT_LABEL } from "@/config/service-kinds";
import { dayLabelIST } from "@/core/time";
import { getMyOrder } from "@/features/consumer/queries";
import { StatusPill } from "@/features/consumer/components/status-pill";
import { CancelOrderButton } from "@/features/consumer/components/cancel-order-button";
import { ConfirmDeliveryButton } from "@/features/consumer/components/confirm-delivery-button";
import { PayOrderButton } from "@/features/payments/components/pay-buttons";
import { RaiseDisputeButton } from "@/features/support/components/report-button";
import { getMyReviewState } from "@/features/reviews/queries";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Order" };

const STEPS: { status: ShopOrderStatus; label: string }[] = [
  { status: "placed", label: "Order placed" },
  { status: "accepted", label: "Store is preparing it" },
  { status: "out_for_delivery", label: "Out for delivery" },
  { status: "delivered", label: "Delivered" },
];

const card = "rounded-card border border-line bg-surface";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getMyOrder(id);
  if (!data) notFound();
  const { order, items, vendorName, vendorSlug } = data;
  const status = order.status as ShopOrderStatus;
  const stepIndex = STEPS.findIndex((s) => s.status === status);
  const closedBad = status === "cancelled" || status === "rejected";
  // Only a delivered order offers the review link, so skip the lookup otherwise.
  const myReview = status === "delivered" ? await getMyReviewState(order.vendorId) : null;

  const paymentLine =
    order.paymentMode === "online"
      ? order.paymentStatus === "paid"
        ? "Paid online."
        : order.paymentStatus === "refund_due"
          ? "Paid online. Your refund is being processed."
          : order.paymentStatus === "refunded"
            ? "Paid online and refunded."
            : "Waiting for online payment."
      : order.paymentMode === "cod"
        ? "Pay on delivery by cash or UPI."
        : "Added to your monthly bill from " + vendorName + ".";

  return (
    <div className="pb-10">
      <ScreenHeader title={vendorName} back="/app/orders" backLabel="Back to Orders" />
      <div className="space-y-4 px-4 pt-4">
        <section aria-labelledby="order-status" className={card + " p-4"}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="order-status" className="text-[17px] font-semibold leading-tight text-ink">Order status</h2>
              <p className="mt-0.5 truncate text-[13px] tabular-nums text-muted">
                {order.number} · {dayLabelIST(order.deliverOn)} · {SLOT_LABEL[order.slot] ?? order.slot}
              </p>
            </div>
            <StatusPill status={status} />
          </div>
          {closedBad ? (
            <p className="mt-3 text-[15px] text-muted">{order.cancelReason ?? (status === "rejected" ? "The store couldn't take this order." : "This order was cancelled.")}</p>
          ) : (
            <ol className="mt-4">
              {STEPS.map((step, i) => {
                const done = i <= stepIndex;
                return (
                  <li key={step.status} className="flex gap-3" aria-current={i === stepIndex ? "step" : undefined}>
                    <div className="flex flex-col items-center">
                      <span className={"flex h-6 w-6 items-center justify-center rounded-full " + (done ? "bg-good text-white" : "border-2 border-line bg-surface")}>
                        {done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                      </span>
                      {i < STEPS.length - 1 && <span aria-hidden="true" className={"h-6 w-0.5 " + (i < stepIndex ? "bg-good" : "bg-line")} />}
                    </div>
                    <p className={"pt-0.5 text-[15px] " + (done ? "font-semibold text-ink" : "text-muted")}>
                      {step.label}
                      <span className="sr-only">{done ? " (done)" : " (not yet)"}</span>
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section aria-labelledby="order-items" className={card + " p-4"}>
          <h2 id="order-items" className="text-[17px] font-semibold text-ink">Items</h2>
          <ul className="mt-3 space-y-2 text-[15px]">
            {items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3">
                <span className="min-w-0 text-ink">{i.qty} × {i.name}</span>
                <span className="shrink-0 tabular-nums text-ink">{formatINR(i.lineTotalPaise)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-3">
            <PriceBreakupList breakup={storedBreakup(order)} gstBps={0} gstIncluded={order.gstIncluded} totalLabel="Total" />
          </div>
          <p className="mt-3 text-[13px] text-muted">{paymentLine}</p>
        </section>

        <details className={card + " group overflow-hidden"}>
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1 truncate">Delivering to</span>
            <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
          </summary>
          <div className="space-y-2 px-4 pb-4 text-[15px] leading-relaxed text-ink">
            <p>{order.address}</p>
            {order.notes && <p className="text-muted">Note: {order.notes}</p>}
          </div>
        </details>

        <div className="space-y-3 pt-2">
          {status === "awaiting_payment" && <PayOrderButton orderId={order.id} totalPaise={order.totalPaise} />}
          <ConfirmDeliveryButton
            orderId={order.id}
            status={status}
            vendorDeliveredAt={order.vendorDeliveredAt}
            consumerDeliveredAt={order.consumerDeliveredAt}
          />
          {!isOpenStatus(status) && (
            <Link href={`/app/store/${vendorSlug}`} className={actionClass("daily", "secondary", "w-full")}>
              Order again
            </Link>
          )}
          {(status === "placed" || status === "awaiting_payment") && <CancelOrderButton orderId={order.id} />}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5">
          {myReview && (
            <Link
              href={`/app/store/${vendorSlug}#reviews`}
              className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Star className="h-4 w-4" aria-hidden="true" />
              {myReview.mine ? `You rated ${myReview.mine.rating}/5` : `Rate ${vendorName}`}
            </Link>
          )}
          <RaiseDisputeButton
            orderId={order.id}
            vendorId={order.vendorId}
            vendorName={vendorName}
            label="Report a problem"
            variant="compact"
            className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-muted transition-colors hover:text-bad"
          />
        </div>
      </div>
    </div>
  );
}
