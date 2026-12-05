import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@/core/money";
import { dayLabelIST } from "@/core/time";
import { getAdminEntityActivity, getAdminHousehold } from "@/features/admin/ops-queries";
import { istDateLabel, istDateTimeLabel, istDateTimeYearLabel, paymentStatusLabel } from "@/features/admin/format";
import { StatusPill } from "@/features/consumer/components/status-pill";
import { BookingStatus } from "@/features/bookings/components/booking-status";
import { TicketStatusBadge } from "@/features/support/components/ticket-status-badge";
import { AdminHouseholdNoteForm } from "@/features/admin/components/admin-note-form";
import { AdminChip, AdminFact, AdminPage, AdminPageHeader, AdminSection } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Household" };

const DAY: Record<string, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const none = (text: string) => <p className="px-4 py-3 text-sm text-muted">{text}</p>;

export default async function AdminHouseholdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = decodeURIComponent(id);
  const [h, activity] = await Promise.all([getAdminHousehold(userId), getAdminEntityActivity("household", userId, 50)]);
  if (!h) notFound();
  const p = h.profile;
  const notes = activity.filter((a) => a.action === "household.note");
  const totalDue = h.stores.reduce((sum, s) => sum + Math.max(0, s.balancePaise), 0);

  return (
    <AdminPage className="max-w-5xl">
      <AdminPageHeader back={{ href: "/admin/households", label: "All households" }} title={p.name} description={`Joined ${istDateLabel(p.createdAt)} · ${p.area}, ${p.city}`} />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "App orders", value: String(h.orderStats.count), sub: `${h.orderStats.delivered} delivered` },
          { label: "Spent on orders", value: formatINR(h.orderStats.spentPaise), sub: "Delivered orders" },
          { label: "Stores", value: String(h.stores.length), sub: `${h.plans.filter((x) => x.active).length} active plans` },
          { label: "Owes stores", value: formatINR(totalDue), sub: "From the ledger" },
        ].map((k) => (
          <div key={k.label} className="rounded-card border border-line bg-surface p-4">
            <dt className="text-xs font-medium text-muted">{k.label}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums text-ink sm:text-2xl">{k.value}</dd>
            <dd className="mt-0.5 text-xs text-muted">{k.sub}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <AdminSection title="App orders" aside={
              h.orderStats.count > 10 ? (
                <Link href={`/admin/orders?q=${encodeURIComponent(p.phone)}`} className="font-semibold text-accent hover:underline">
                  All {h.orderStats.count} orders
                </Link>
              ) : undefined
            }
          >
            {h.orders.length === 0 ? (
              none("No app orders yet.")
            ) : (
              <ul className="divide-y divide-line">
                {h.orders.slice(0, 10).map(({ order, vendorName }) => (
                  <li key={order.id}>
                    <Link href={`/admin/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm transition hover:bg-bg/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                      <span className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-accent">{order.number}</span>
                        <span className="ml-2 text-ink">{vendorName}</span>
                        <span className="block text-xs text-muted">{istDateTimeLabel(order.createdAt)} · {paymentStatusLabel(order.paymentStatus)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums text-ink">{formatINR(order.totalPaise)}</span>
                        <StatusPill status={order.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AdminSection>

          <AdminSection title="Sessions and kids classes">
            {h.sessions.length + h.kidsBookings.length === 0 ? (
              none("No sessions booked yet.")
            ) : (
              <ul className="divide-y divide-line">
                {h.sessions.map(({ booking, vendorName, serviceName }) => (
                  <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-ink">{booking.number}</span>
                      <span className="ml-2 text-ink">{serviceName ?? "Session"} · {vendorName}</span>
                      <span className="block text-xs text-muted">{istDateTimeYearLabel(booking.startsAt)} · {paymentStatusLabel(booking.paymentStatus)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-ink">{formatINR(booking.pricePaise)}</span>
                      <BookingStatus status={booking.status} />
                    </span>
                  </li>
                ))}
                {h.kidsBookings.map(({ booking, vendorName, serviceTitle, childName }) => (
                  <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-ink">{booking.number}</span>
                      <span className="ml-2 text-ink">{serviceTitle ?? "Kids class"} · {vendorName}</span>
                      <span className="block text-xs text-muted">
                        {istDateTimeYearLabel(booking.startsAt)}
                        {childName ? ` · for ${childName}` : ""} · {paymentStatusLabel(booking.paymentStatus)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-ink">{formatINR(booking.priceSnapshotPaise + booking.materialFeeSnapshotPaise)}</span>
                      <AdminChip tone={booking.bookingStatus === "cancelled" ? "bad" : booking.bookingStatus === "completed" ? "good" : "info"}>{booking.bookingStatus}</AdminChip>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </AdminSection>

          <AdminSection title="Plans">
            {h.plans.length === 0 ? (
              none("No recurring plans.")
            ) : (
              <ul className="divide-y divide-line">
                {h.plans.map(({ plan, vendorName, productName, active }) => (
                  <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="text-ink">{plan.qty} × {productName ?? "Item"} · {vendorName}</span>
                      <span className="block text-xs text-muted">
                        {plan.days.map((d) => DAY[d] ?? d).join(", ")} · from {dayLabelIST(plan.startsOn)}
                        {plan.endsOn ? ` to ${dayLabelIST(plan.endsOn)}` : ""}
                      </span>
                    </span>
                    <AdminChip tone={active ? "good" : "neutral"}>{active ? "Active" : "Ended"}</AdminChip>
                  </li>
                ))}
              </ul>
            )}
          </AdminSection>

          <AdminSection title="Tickets">
            {h.tickets.length === 0 ? (
              none("No tickets raised.")
            ) : (
              <ul className="divide-y divide-line">
                {h.tickets.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/tickets?q=${encodeURIComponent(t.number)}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm transition hover:bg-bg/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                      <span className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-accent">{t.number}</span>
                        <span className="ml-2 text-ink">{t.subject}</span>
                        <span className="block text-xs text-muted">{istDateTimeLabel(t.createdAt)}{t.vendorName ? ` · ${t.vendorName}` : ""}</span>
                      </span>
                      <TicketStatusBadge status={t.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AdminSection>
        </div>

        {/* On a phone the profile comes first; on desktop it sits beside the history. */}
        <div className="order-first space-y-5 lg:order-none">
          <AdminSection title="Profile">
            <dl className="space-y-3 px-4 py-3">
              <AdminFact label="Phone"><a href={`tel:${p.phone}`} className="tabular-nums hover:underline">{p.phone}</a></AdminFact>
              <AdminFact label="Email">{p.email ? <a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a> : "Not given"}</AdminFact>
              <AdminFact label="Address">
                {p.flat}, {p.floor ? `floor ${p.floor}, ` : ""}{p.tower ? `${p.tower}, ` : ""}{p.society}
                <span className="block">{p.area}, {p.city}</span>
                {p.landmark && <span className="block text-muted">Near {p.landmark}</span>}
              </AdminFact>
              <AdminFact label="Map pin">
                {p.latitude != null && p.longitude != null ? (
                  <a href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                    Open in Maps<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  "Not set"
                )}
              </AdminFact>
              <AdminFact label="User ID"><span className="break-all font-mono text-xs">{p.userId}</span></AdminFact>
            </dl>
          </AdminSection>

          <AdminSection title="Children">
            {h.children.length === 0 ? (
              none("No children added.")
            ) : (
              <ul className="divide-y divide-line">
                {h.children.map((c) => (
                  <li key={c.id} className="px-4 py-2.5 text-sm">
                    <p className="font-medium text-ink">{c.displayName}</p>
                    <p className="text-xs text-muted">
                      {[c.schoolClass, c.birthYear ? `born ${c.birthYear}` : null].filter(Boolean).join(" · ") || "No class or age given"}
                    </p>
                    {c.activityNotes && <p className="mt-1 text-xs text-muted">Notes from the parent: {c.activityNotes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </AdminSection>

          <AdminSection title="Stores">
            {h.stores.length === 0 ? (
              none("Not a customer of any store yet.")
            ) : (
              <ul className="divide-y divide-line">
                {h.stores.map((s) => (
                  <li key={s.customerId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <Link href={`/admin/vendors/${s.vendorId}`} className="min-w-0 truncate font-medium text-accent hover:underline">{s.vendorName}</Link>
                    <span className={"shrink-0 tabular-nums " + (s.balancePaise > 0 ? "text-bad" : "text-muted")}>
                      {s.balancePaise > 0 ? `Owes ${formatINR(s.balancePaise)}` : s.balancePaise < 0 ? `Credit ${formatINR(-s.balancePaise)}` : "Settled"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </AdminSection>

          <AdminSection title="Internal notes" aside={notes.length ? `${notes.length}` : undefined}>
            {notes.length === 0 ? (
              none("No notes yet.")
            ) : (
              <ul className="divide-y divide-line">
                {notes.map((n) => (
                  <li key={n.id} className="px-4 py-2.5 text-sm">
                    <p className="whitespace-pre-line text-ink">{String(n.data.note ?? "")}</p>
                    <p className="mt-0.5 text-xs text-muted">{n.actor} · {istDateTimeYearLabel(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
            <AdminHouseholdNoteForm userId={p.userId} />
          </AdminSection>
        </div>
      </div>
    </AdminPage>
  );
}
