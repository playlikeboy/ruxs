import { Hint } from "@/components/ui/hint";
import Link from "next/link";
import { ArrowRight, ChevronRight, Plus } from "lucide-react";
import { formatINR } from "@/core/money";
import { getAdminOverview, getOnboardCategories } from "@/features/admin/queries";
import { getAdminActionQueue } from "@/features/admin/ops-queries";
import { istDateTimeLabel } from "@/features/admin/format";
import { StatusPill } from "@/features/consumer/components/status-pill";
import { AdminOverviewClient } from "@/features/admin/components/admin-overview-client";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Overview" };

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export default async function AdminOverviewPage() {
  const [o, { queue: q, today }, categories] = await Promise.all([getAdminOverview(), getAdminActionQueue(), getOnboardCategories()]);
  const categoryLabels = Object.fromEntries(categories.map((c) => [c.id, c.label]));

  // Most time-critical first. Each row links to the list already filtered to those rows.
  const queue = [
    { n: q.stuckOrders, label: plural(q.stuckOrders, "Stuck order", "Stuck orders"), hint: "New for over 30 minutes, or still open after delivery day", href: "/admin/orders?stuck=1", urgent: true },
    { n: q.urgentTickets, label: plural(q.urgentTickets, "Urgent ticket", "Urgent tickets"), hint: "Open tickets marked urgent", href: "/admin/tickets?status=active&priority=urgent", urgent: true },
    { n: q.orderRefunds + q.bookingRefunds, label: plural(q.orderRefunds + q.bookingRefunds, "Refund due", "Refunds due"), hint: "Paid online, then cancelled. Pay from Payouts", href: "/admin/payouts", urgent: true },
    { n: q.openTickets, label: plural(q.openTickets, "Open ticket", "Open tickets"), hint: "Open or in progress", href: "/admin/tickets?status=active", urgent: false },
    { n: q.newApplications, label: plural(q.newApplications, "New application", "New applications"), hint: "Merchants to call back", href: "/admin/applications", urgent: false },
    { n: q.pendingVendors, label: plural(q.pendingVendors, "Store pending approval", "Stores pending approval"), hint: "Created but not live yet", href: "/admin/vendors?status=pending", urgent: false },
    { n: q.kidsToVet, label: plural(q.kidsToVet, "Kids provider to vet", "Kids providers to vet"), hint: "Hidden from parents until vetted", href: "/admin/kids", urgent: false },
    { n: q.openPayouts, label: plural(q.openPayouts, "Withdrawal request", "Withdrawal requests"), hint: "Stores waiting for their money", href: "/admin/payouts", urgent: false },
    { n: q.failedPayments, label: plural(q.failedPayments, "Failed payment", "Failed payments"), hint: "Online payments that failed in the last 7 days", href: "/admin/orders?payment=failed", urgent: false },
    { n: q.unpaidOnline, label: plural(q.unpaidOnline, "Unpaid online order", "Unpaid online orders"), hint: "Checkout started, payment not finished", href: "/admin/orders?status=awaiting_payment", urgent: false },
  ].filter((r) => r.n > 0);

  const todayTiles = [
    { label: "Orders placed", value: String(today.orders), sub: `${formatINR(today.orderValuePaise)} order value`, href: `/admin/orders?from=${today.date}&to=${today.date}` },
    { label: "Orders delivered", value: String(today.delivered), sub: `${o.openOrders} still open`, href: "/admin/orders?status=delivered" },
    { label: "Sessions today", value: String(today.bookings), sub: "Confirmed or completed", href: `/admin/bookings?from=${today.date}&to=${today.date}` },
    { label: "New households", value: String(today.households), sub: `${today.tickets} ${plural(today.tickets, "ticket", "tickets")} raised today`, href: "/admin/households" },
  ];

  const totals = [
    { label: "Active stores", value: o.vendors.active, sub: `${o.vendors.pending} pending · ${o.vendors.suspended} suspended`, href: "/admin/vendors" },
    { label: "Households", value: o.households, sub: `${o.customers} store connections`, href: "/admin/households" },
    { label: "Active plans", value: o.activeSubs, sub: "Recurring deliveries", href: "/admin/vendors" },
    { label: "Open app orders", value: o.openOrders, sub: `${o.ordersToday} to deliver today`, href: "/admin/orders" },
  ];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <Hint id="admin-overview">
        New merchants apply at /apply and show up under Applications. Call them, add notes, then approve to create the store and its login.
      </Hint>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">Overview</h1>
          <p className="mt-1 text-sm text-muted">What needs you now, today&apos;s numbers, then the last 30 days.</p>
        </div>
        <Link href="/admin/vendors/new" className={buttonClass("primary", "md")}>
          <Plus className="h-4 w-4" aria-hidden="true" /> New vendor
        </Link>
      </div>

      <section aria-labelledby="needs-action" className="space-y-2">
        <h2 id="needs-action" className="text-base font-semibold text-ink">
          Needs action
        </h2>
        {queue.length === 0 ? (
          <p className="rounded-card border border-line bg-surface px-4 py-5 text-sm text-muted">
            <span className="font-semibold text-ink">Nothing is waiting.</span> No stuck orders, refunds, tickets, applications, vetting or withdrawals need you right now.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {queue.map((r) => (
              <li key={r.label}>
                <Link href={r.href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition hover:bg-bg/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                  <span className={"flex h-9 min-w-9 items-center justify-center rounded-control px-2 text-base font-bold tabular-nums " + (r.urgent ? "bg-blush text-bad" : "bg-butter text-warn")}>{r.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{r.label}</span>
                    <span className="block truncate text-xs text-muted">{r.hint}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="today" className="space-y-2">
        <h2 id="today" className="text-base font-semibold text-ink">
          Today
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {todayTiles.map((k) => (
            <Link key={k.label} href={k.href} className="rounded-card border border-line bg-surface p-4 transition hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <p className="text-xs font-medium text-muted">{k.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-ink sm:text-[28px]">{k.value}</p>
              <p className="mt-0.5 truncate text-xs text-muted">{k.sub}</p>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="platform" className="space-y-2">
        <h2 id="platform" className="text-base font-semibold text-ink">
          Platform
        </h2>
        <dl className="grid grid-cols-2 divide-line overflow-hidden rounded-card border border-line bg-surface max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r lg:grid-cols-4 lg:divide-x">
          {totals.map((k) => (
            <Link key={k.label} href={k.href} className="block border-line p-4 transition hover:bg-bg/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
              <dt className="text-xs font-medium text-muted">{k.label}</dt>
              <dd className="mt-1 text-xl font-bold tabular-nums text-ink">{k.value}</dd>
              <dd className="mt-0.5 truncate text-xs text-muted">{k.sub}</dd>
            </Link>
          ))}
        </dl>
      </section>

      {/* 30-day volume and category distribution */}
      <AdminOverviewClient data={o} categoryLabels={categoryLabels} />

      <section aria-labelledby="latest-orders" className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="latest-orders" className="text-base font-semibold text-ink">
            Latest app orders
          </h2>
          <Link href="/admin/orders" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent hover:underline sm:min-h-0">
            All orders <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        {o.recent.length === 0 ? (
          <p className="rounded-card border border-dashed border-line bg-surface px-4 py-8 text-center text-sm text-muted">No app orders yet. They show here as soon as a household checks out.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {o.recent.map(({ order, vendorName }) => (
              <li key={order.id}>
                <Link href={`/admin/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm transition hover:bg-bg/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{vendorName}</span>
                    <span className="block text-xs text-muted">
                      <span className="font-mono">{order.number}</span> · {istDateTimeLabel(order.createdAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="font-semibold tabular-nums text-ink">{formatINR(order.totalPaise)}</span>
                    <StatusPill status={order.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
