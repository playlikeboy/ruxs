import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@/core/money";
import { dayLabelIST } from "@/core/time";
import { orderTimeline } from "@/core/admin-lists";
import { getAdminEntityActivity, getAdminOrderDetail } from "@/features/admin/ops-queries";
import { istDateTimeYearLabel, paymentModeLabel, paymentStatusLabel } from "@/features/admin/format";
import { StatusPill } from "@/features/consumer/components/status-pill";
import { AdminOrderActions } from "@/features/admin/components/admin-order-actions";
import { AdminChip, AdminFact, AdminPage, AdminPageHeader, AdminSection } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Order" };

const SLOT: Record<string, string> = { asap: "As soon as possible", morning: "Morning", lunch: "Lunch", evening: "Evening", dinner: "Dinner" };
const DOT = { neutral: "bg-muted", good: "bg-good", bad: "bg-bad", warn: "bg-warn" };

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, activity] = await Promise.all([getAdminOrderDetail(id), getAdminEntityActivity("shop_order", id)]);
  if (!detail) notFound();
  const { order, vendor, customer, items, payments, ledger, tickets } = detail;

  const timeline = orderTimeline({
    order,
    payments,
    adminActions: activity.map((a) => ({
      at: a.createdAt,
      actor: a.actor,
      action: a.action === "shop_order.cancel" ? "cancelled" : `moved to ${String(a.data.to ?? "").replaceAll("_", " ")}`,
      reason: typeof a.data.reason === "string" ? a.data.reason : undefined,
    })),
  });
  const paidOnline = order.paymentMode === "online" && order.paymentStatus === "paid";

  return (
    <AdminPage className="max-w-5xl">
      <AdminPageHeader
        back={{ href: "/admin/orders", label: "All orders" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xl sm:text-2xl">{order.number}</span>
            <StatusPill status={order.status} />
            {order.paymentStatus === "refund_due" && <AdminChip tone="bad">Refund due</AdminChip>}
          </span>
        }
        description={`Placed ${istDateTimeYearLabel(order.createdAt)}`}
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <AdminSection title="Items">
            <ul className="divide-y divide-line">
              {items.map((i) => (
                <li key={i.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="tabular-nums text-muted">{i.qty} ×</span> <span className="text-ink">{i.name}</span>
                    <span className="ml-2 text-xs tabular-nums text-muted">{formatINR(i.unitPricePaise)} each</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-ink">{formatINR(i.lineTotalPaise)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-1 border-t border-line px-4 py-3 text-sm">
              <div className="flex justify-between text-muted"><dt>Subtotal</dt><dd className="tabular-nums">{formatINR(order.subtotalPaise)}</dd></div>
              {order.discountPaise > 0 && <div className="flex justify-between text-muted"><dt>Discount</dt><dd className="tabular-nums">−{formatINR(order.discountPaise)}</dd></div>}
              {order.gstPaise > 0 && <div className="flex justify-between text-muted"><dt>GST {order.gstIncluded ? "(included)" : ""}</dt><dd className="tabular-nums">{formatINR(order.gstPaise)}</dd></div>}
              <div className="flex justify-between text-muted"><dt>Delivery fee</dt><dd className="tabular-nums">{formatINR(order.deliveryFeePaise)}</dd></div>
              <div className="flex justify-between pt-1 font-semibold text-ink"><dt>Total</dt><dd className="tabular-nums">{formatINR(order.totalPaise)}</dd></div>
            </dl>
          </AdminSection>

          <AdminSection title="Timeline" aside="India time">
            <ol className="space-y-3 px-4 py-3">
              {timeline.map((e, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[e.tone]}`} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{e.title}</p>
                    <p className="text-xs text-muted">
                      {istDateTimeYearLabel(e.at)}
                      {e.detail ? ` · ${e.detail}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </AdminSection>

          <AdminSection title="Money" aside="Ledger rows are never edited">
            <dl className="grid grid-cols-2 gap-3 px-4 py-3 sm:grid-cols-3">
              <AdminFact label="Payment">{paymentModeLabel(order.paymentMode)}</AdminFact>
              <AdminFact label="Payment status">{paymentStatusLabel(order.paymentStatus)}</AdminFact>
              <AdminFact label="Order total"><span className="tabular-nums">{formatINR(order.totalPaise)}</span></AdminFact>
            </dl>
            {payments.length > 0 && (
              <ul className="divide-y divide-line border-t border-line">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="min-w-0 text-muted">
                      Online payment · <span className="font-mono text-xs">{p.razorpayPaymentId ?? p.razorpayOrderId}</span>
                      {p.failureReason ? ` · ${p.failureReason}` : ""}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-ink">{formatINR(p.amountPaise)}</span>
                      <AdminChip tone={p.status === "paid" ? "good" : p.status === "failed" ? "bad" : "neutral"}>{p.status === "created" ? "Not completed" : p.status}</AdminChip>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {ledger.length > 0 ? (
              <ul className="divide-y divide-line border-t border-line">
                {ledger.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 text-muted">
                      Ledger · {l.type === "delivery" ? "charge" : l.type} · {l.notes ?? ""}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink">{formatINR(l.amountPaise)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t border-line px-4 py-2.5 text-sm text-muted">
                {order.status === "delivered"
                  ? "No ledger rows were found for this order."
                  : order.status === "cancelled" || order.status === "rejected"
                    ? "No ledger rows. The order closed before delivery, so nothing was charged."
                    : "No ledger rows yet. The charge is written when the order is delivered."}
              </p>
            )}
            {order.paymentStatus === "refund_due" && (
              <p className="border-t border-line px-4 py-3 text-sm text-bad">
                A refund of {formatINR(order.totalPaise)} is due to the household.{" "}
                <Link href="/admin/payouts" className="font-semibold underline">Pay it from Payouts</Link>
              </p>
            )}
          </AdminSection>
        </div>

        <div className="space-y-5">
          <AdminSection title="Admin actions">
            <AdminOrderActions orderId={order.id} number={order.number} status={order.status} paidOnline={paidOnline} />
          </AdminSection>

          <AdminSection title="Delivery">
            <dl className="space-y-3 px-4 py-3">
              <AdminFact label="Deliver on">{dayLabelIST(order.deliverOn)} · {SLOT[order.slot] ?? order.slot}</AdminFact>
              <AdminFact label="Address">{order.address}</AdminFact>
              {order.notes && <AdminFact label="Household note">{order.notes}</AdminFact>}
              {order.cancelReason && <AdminFact label="Cancel reason">{order.cancelReason}</AdminFact>}
            </dl>
          </AdminSection>

          <AdminSection title="Household">
            <dl className="space-y-3 px-4 py-3">
              <AdminFact label="Name">
                {customer.userId ? (
                  <Link href={`/admin/households/${customer.userId}`} className="font-medium text-accent hover:underline">{customer.name}</Link>
                ) : (
                  customer.name
                )}
              </AdminFact>
              <AdminFact label="Phone"><a href={`tel:${customer.phone}`} className="tabular-nums hover:underline">{customer.phone}</a></AdminFact>
            </dl>
          </AdminSection>

          <AdminSection title="Store">
            <dl className="space-y-3 px-4 py-3">
              <AdminFact label="Name">
                <Link href={`/admin/vendors/${vendor.id}`} className="font-medium text-accent hover:underline">{vendor.name}</Link>
              </AdminFact>
              <AdminFact label="Area">{vendor.area}, {vendor.city}</AdminFact>
              <AdminFact label="Phone"><a href={`tel:${vendor.phone}`} className="tabular-nums hover:underline">{vendor.phone}</a></AdminFact>
              <AdminFact label="Store's order screen">
                <Link href={`/merchant-panel/${vendor.slug}/orders`} className="text-accent hover:underline">Open merchant panel</Link>
              </AdminFact>
            </dl>
          </AdminSection>

          {tickets.length > 0 && (
            <AdminSection title="Tickets about this order">
              <ul className="divide-y divide-line">
                {tickets.map((t) => (
                  <li key={t.id} className="px-4 py-2.5 text-sm">
                    <Link href={`/admin/tickets?q=${encodeURIComponent(t.number)}`} className="font-mono text-xs font-semibold text-accent hover:underline">{t.number}</Link>
                    <p className="text-ink">{t.subject}</p>
                    <p className="text-xs capitalize text-muted">{t.status.replaceAll("_", " ")}</p>
                  </li>
                ))}
              </ul>
            </AdminSection>
          )}
        </div>
      </div>
    </AdminPage>
  );
}
