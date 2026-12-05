import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@/core/money";
import { MODE_LABEL } from "@/core/booking";
import { getAdminBookingDetail, getAdminEntityActivity } from "@/features/admin/ops-queries";
import { istDateTimeYearLabel, paymentModeLabel, paymentStatusLabel } from "@/features/admin/format";
import { BookingStatus } from "@/features/bookings/components/booking-status";
import { AdminBookingActions } from "@/features/admin/components/admin-booking-actions";
import { AdminChip, AdminFact, AdminPage, AdminPageHeader, AdminSection } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Booking" };

const DOT = { neutral: "bg-muted", good: "bg-good", bad: "bg-bad", warn: "bg-warn" };

export default async function AdminBookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, activity] = await Promise.all([getAdminBookingDetail(id), getAdminEntityActivity("booking", id)]);
  if (!detail) notFound();
  const { booking: b, vendor, customer, serviceName, tickets } = detail;
  const open = b.status === "held" || b.status === "confirmed";
  const prepaid = b.paymentMode === "online" && b.paymentStatus === "paid";

  const events: { at: Date; title: string; detail?: string; tone: keyof typeof DOT }[] = [{ at: b.createdAt, title: b.paymentMode === "online" ? "Slot held, payment started" : "Session booked", tone: "neutral" }];
  if (b.confirmedAt) events.push({ at: b.confirmedAt, title: "Confirmed", tone: "good" });
  if (b.collectedAt) events.push({ at: b.collectedAt, title: "Payment collected at the session", tone: "good" });
  if (b.closedAt) events.push({ at: b.closedAt, title: b.status === "no_show" ? "Closed as missed" : "Closed as completed", tone: b.status === "no_show" ? "bad" : "good" });
  if (b.cancelledAt || b.status === "cancelled") events.push({ at: b.cancelledAt ?? b.updatedAt, title: "Cancelled", detail: b.cancelReason ?? undefined, tone: "bad" });
  for (const a of activity) events.push({ at: a.createdAt, title: "Admin action: cancelled", detail: [a.actor, typeof a.data.reason === "string" ? a.data.reason : null].filter(Boolean).join(" · "), tone: "warn" });
  events.sort((x, y) => x.at.getTime() - y.at.getTime());

  return (
    <AdminPage className="max-w-5xl">
      <AdminPageHeader
        back={{ href: "/admin/bookings", label: "All bookings" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xl sm:text-2xl">{b.number}</span>
            <BookingStatus status={b.status} />
            {b.paymentStatus === "refund_due" && <AdminChip tone="bad">Refund due</AdminChip>}
          </span>
        }
        description={`${serviceName ?? "Session"} · ${istDateTimeYearLabel(b.startsAt)}`}
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <AdminSection title="Session">
            <dl className="grid grid-cols-2 gap-3 px-4 py-3 sm:grid-cols-3">
              <AdminFact label="Service">{serviceName ?? "Session"}</AdminFact>
              <AdminFact label="Starts">{istDateTimeYearLabel(b.startsAt)}</AdminFact>
              <AdminFact label="Ends">{istDateTimeYearLabel(b.endsAt)}</AdminFact>
              <AdminFact label="Where">{MODE_LABEL[b.mode] ?? b.mode}</AdminFact>
              {b.address && <AdminFact label="Address">{b.address}</AdminFact>}
              {b.notes && <AdminFact label="Household note">{b.notes}</AdminFact>}
            </dl>
          </AdminSection>

          <AdminSection title="Timeline" aside="India time">
            <ol className="space-y-3 px-4 py-3">
              {events.map((e, i) => (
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

          <AdminSection title="Money">
            <dl className="grid grid-cols-2 gap-3 px-4 py-3 sm:grid-cols-4">
              <AdminFact label="Fee"><span className="tabular-nums">{formatINR(b.pricePaise)}</span></AdminFact>
              <AdminFact label="Payment">{paymentModeLabel(b.paymentMode)}</AdminFact>
              <AdminFact label="Payment status">{paymentStatusLabel(b.paymentStatus)}</AdminFact>
              {b.refundPaise != null && b.refundPaise > 0 && <AdminFact label="Refund"><span className="tabular-nums">{formatINR(b.refundPaise)}</span></AdminFact>}
            </dl>
            {b.paymentStatus === "refund_due" && (
              <p className="border-t border-line px-4 py-3 text-sm text-bad">
                A refund is due to the household. <Link href="/admin/payouts" className="font-semibold underline">Pay it from Payouts</Link>
              </p>
            )}
          </AdminSection>
        </div>

        <div className="space-y-5">
          <AdminSection title="Admin actions">
            <AdminBookingActions bookingId={b.id} number={b.number} open={open} prepaidPaise={prepaid ? b.pricePaise : 0} />
          </AdminSection>

          <AdminSection title="Household">
            <dl className="space-y-3 px-4 py-3">
              <AdminFact label="Name">
                {customer.userId ? <Link href={`/admin/households/${encodeURIComponent(customer.userId)}`} className="font-medium text-accent hover:underline">{customer.name}</Link> : customer.name}
              </AdminFact>
              <AdminFact label="Phone"><a href={`tel:${customer.phone}`} className="tabular-nums hover:underline">{customer.phone}</a></AdminFact>
            </dl>
          </AdminSection>

          <AdminSection title="Provider">
            <dl className="space-y-3 px-4 py-3">
              <AdminFact label="Name"><Link href={`/admin/vendors/${vendor.id}`} className="font-medium text-accent hover:underline">{vendor.name}</Link></AdminFact>
              <AdminFact label="Area">{vendor.area}, {vendor.city}</AdminFact>
              <AdminFact label="Phone"><a href={`tel:${vendor.phone}`} className="tabular-nums hover:underline">{vendor.phone}</a></AdminFact>
              <AdminFact label="Free cancellation">Up to {vendor.cancelCutoffHours} hours before the start</AdminFact>
              <AdminFact label="Provider's bookings"><Link href={`/merchant-panel/${vendor.slug}/bookings`} className="text-accent hover:underline">Open merchant panel</Link></AdminFact>
            </dl>
          </AdminSection>

          {tickets.length > 0 && (
            <AdminSection title="Tickets about this session">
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
