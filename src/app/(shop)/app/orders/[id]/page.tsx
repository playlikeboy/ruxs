import { notFound } from "next/navigation";
import { CalendarDays, Clock, CreditCard, Hash, LifeBuoy, MapPin, RotateCcw, Star } from "lucide-react";
import { storedBreakup } from "@/core/pricing";
import { formatINR } from "@/core/money";
import { isOpenStatus, type ShopOrderStatus } from "@/core/shop";
import { SLOT_LABEL } from "@/config/service-kinds";
import { dayLabelIST } from "@/core/time";
import { getMyOrder } from "@/features/consumer/queries";
import { OrderStatusPill } from "@/features/consumer/components/status-pill";
import { CancelOrderButton } from "@/features/consumer/components/cancel-order-button";
import { ConfirmDeliveryButton } from "@/features/consumer/components/confirm-delivery-button";
import { PayOrderButton } from "@/features/payments/components/pay-buttons";
import { RaiseDisputeButton } from "@/features/support/components/report-button";
import { getMyReviewState } from "@/features/reviews/queries";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { StatusSteps } from "@/components/app-ui/status-steps";
import { Notice } from "@/components/app-ui/notice";
import { FactList, SummaryList } from "@/components/app-ui/fact-list";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { AppButtonLink } from "@/components/app-ui/button";

export const metadata = { title: "Order" };

const STEPS: { status: ShopOrderStatus; label: string }[] = [
  { status: "placed", label: "Order placed" },
  { status: "accepted", label: "Store is preparing it" },
  { status: "out_for_delivery", label: "Out for delivery" },
  { status: "delivered", label: "Delivered" },
];

const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const at = (d: Date | null | undefined) => (d ? timeFmt.format(d) : undefined);

/** A row-shaped trigger for the report sheet, so it sits in the Help ListGroup like a ListRow. */
const REPORT_ROW =
  "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-ui-body font-semibold text-ink transition-colors duration-150 hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&>svg]:box-content [&>svg]:h-5 [&>svg]:w-5 [&>svg]:shrink-0 [&>svg]:rounded-ui-control [&>svg]:bg-sunken [&>svg]:p-2.5 [&>svg]:text-brand-deep";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getMyOrder(id);
  if (!data) notFound();
  const { order, items, vendorName, vendorSlug } = data;
  const status = order.status as ShopOrderStatus;
  const stepIndex = STEPS.findIndex((s) => s.status === status);
  const stopped = status === "cancelled" || status === "rejected";
  const awaitingPayment = status === "awaiting_payment";
  // Only a delivered order offers the review link, so skip the lookup otherwise.
  const myReview = status === "delivered" ? await getMyReviewState(order.vendorId) : null;
  const slot = SLOT_LABEL[order.slot] ?? order.slot;

  const steps = STEPS.map((s) => ({
    label: s.label,
    when: s.status === "placed" ? at(order.createdAt) : s.status === "accepted" ? at(order.acceptedAt) : s.status === "delivered" ? at(order.deliveredAt) : undefined,
  }));
  // "delivered" is the last step and means every step is done.
  const current = status === "delivered" ? STEPS.length : stopped ? (order.acceptedAt ? 2 : 1) : Math.max(stepIndex, 0);

  const paysWith = order.paymentMode === "online" ? "Online" : order.paymentMode === "cod" ? "On delivery" : "Monthly bill";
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
        : `Added to your monthly bill from ${vendorName}.`;

  const bill = storedBreakup(order);
  const billLines = [
    { label: "Item total", paise: bill.itemsPaise },
    ...(bill.discountPaise > 0 ? [{ label: "Store discount", paise: -bill.discountPaise }] : []),
    ...(bill.gstPaise > 0 && !order.gstIncluded ? [{ label: "GST", paise: bill.gstPaise }] : []),
    { label: "Delivery", paise: bill.deliveryFeePaise, freeLabel: "Free" },
  ];
  const gstNote = bill.gstPaise > 0 && order.gstIncluded ? ` Prices include GST of ${formatINR(bill.gstPaise)}.` : "";

  return (
    <ActivityScreen
      header={<ScreenHeader title={vendorName} subtitle={order.number} back="/app/orders" backLabel="Back to Orders" />}
      footer={
        awaitingPayment ? (
          <StickyActionBar>
            <ActionSummary caption="To pay" value={formatINR(order.totalPaise)} />
            <div className="shrink-0">
              <PayOrderButton orderId={order.id} totalPaise={order.totalPaise} block={false} />
            </div>
          </StickyActionBar>
        ) : undefined
      }
    >
      <Section title="Status">
        {awaitingPayment ? (
          <Notice kind="warn" title="Waiting for payment">
            The store starts on your order once it is paid.
          </Notice>
        ) : (
          <div className="space-y-4 rounded-ui-card border border-line bg-surface p-4">
            <OrderStatusPill status={status} />
            <StatusSteps
              steps={steps}
              current={current}
              stopped={stopped ? (order.cancelReason ?? (status === "rejected" ? "The store couldn't take this order" : "This order was cancelled")) : undefined}
            />
          </div>
        )}
      </Section>

      <FactList
        items={[
          { icon: CalendarDays, label: "Delivery", value: dayLabelIST(order.deliverOn) },
          { icon: Clock, label: "Slot", value: slot },
          { icon: CreditCard, label: "Pays", value: paysWith },
          { icon: Hash, label: "Order", value: <span className="tabular-nums">{order.number}</span> },
        ]}
      />

      <Section title="Items">
        <ListGroup label="Items">
          {items.map((i) => (
            <ListRow
              key={i.id}
              title={i.name}
              sub={`${i.qty} × ${formatINR(i.unitPricePaise)}`}
              trailing={<span className="text-ui-body font-semibold tabular-nums text-ink">{formatINR(i.lineTotalPaise)}</span>}
            />
          ))}
        </ListGroup>
        <SummaryList lines={billLines} totalPaise={bill.totalPaise} note={paymentLine + gstNote} />
      </Section>

      <Section title="Delivering to">
        <div className="flex gap-3 rounded-ui-card border border-line bg-surface p-4">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand-deep" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className="text-ui-body text-ink [overflow-wrap:anywhere]">{order.address}</p>
            {order.notes && <p className="text-ui-caption text-muted [overflow-wrap:anywhere]">Note: {order.notes}</p>}
          </div>
        </div>
      </Section>

      <div className="space-y-3 empty:hidden">
        <ConfirmDeliveryButton
          orderId={order.id}
          status={status}
          vendorDeliveredAt={order.vendorDeliveredAt}
          consumerDeliveredAt={order.consumerDeliveredAt}
        />
        {!isOpenStatus(status) && !awaitingPayment && (
          <AppButtonLink variant="secondary" block icon={RotateCcw} href={`/app/store/${vendorSlug}`}>
            Order again
          </AppButtonLink>
        )}
        {(status === "placed" || awaitingPayment) && <CancelOrderButton orderId={order.id} />}
      </div>

      <Section title="Help">
        <ListGroup label="Help with this order">
          {myReview && (
            <ListRow
              href={`/app/store/${vendorSlug}#reviews`}
              icon={Star}
              title={myReview.mine ? `You rated ${myReview.mine.rating} of 5` : `Rate ${vendorName}`}
              sub={myReview.mine ? "Change your review" : "Help other families choose"}
            />
          )}
          <li>
            <RaiseDisputeButton orderId={order.id} vendorId={order.vendorId} vendorName={vendorName} label="Report a problem" variant="compact" className={REPORT_ROW} />
          </li>
          <ListRow href="/app/tickets" icon={LifeBuoy} title="Help and support" sub="Your tickets and replies" />
        </ListGroup>
      </Section>
    </ActivityScreen>
  );
}
