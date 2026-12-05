import Link from "next/link";
import { Search } from "lucide-react";
import { formatINR } from "@/core/money";
import { adminQuickSearch } from "@/features/admin/ops-queries";
import { istDateTimeLabel } from "@/features/admin/format";
import { StatusPill } from "@/features/consumer/components/status-pill";
import { BookingStatus } from "@/features/bookings/components/booking-status";
import { TicketStatusBadge } from "@/features/support/components/ticket-status-badge";
import { AdminChip, AdminEmpty, AdminPage, AdminPageHeader, AdminSection } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Search" };

const row = "flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm transition hover:bg-bg/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

export default async function AdminSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw } = await searchParams;
  const q = (raw ?? "").trim().slice(0, 80);
  const results = await adminQuickSearch(q);
  const total = results ? results.vendors.length + results.households.length + results.orders.length + results.bookings.length + results.tickets.length : 0;

  return (
    <AdminPage className="max-w-4xl">
      <AdminPageHeader title="Search" description="Find a store, household, order, booking or ticket by name, phone or number." />

      <form action="/admin/search" role="search" className="flex gap-2">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Search the admin console</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            name="q"
            defaultValue={q}
            required
            minLength={2}
            maxLength={80}
            autoFocus={!q}
            placeholder="Name, phone, order or ticket number"
            className="h-11 w-full rounded-control border border-line bg-surface pl-9 pr-3 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </label>
        <button type="submit" className="inline-flex h-11 items-center rounded-control bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          Search
        </button>
      </form>

      {!results ? (
        q ? <AdminEmpty title="Type at least 2 characters" /> : null
      ) : total === 0 ? (
        <AdminEmpty title={`Nothing matches "${q}"`} hint="Check the spelling, or try a phone number or the full order number." />
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-muted" aria-live="polite">
            <span className="font-semibold tabular-nums text-ink">{total}</span> {total === 1 ? "match" : "matches"}. Each group shows up to 8.
          </p>

          {results.orders.length > 0 && (
            <AdminSection title="Orders" aside={<Link href={`/admin/orders?q=${encodeURIComponent(q)}`} className="font-semibold text-accent hover:underline">See all in Orders</Link>}>
              <ul className="divide-y divide-line">
                {results.orders.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/orders/${o.id}`} className={row}>
                      <span className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-accent">{o.number}</span>
                        <span className="ml-2 text-ink">{o.vendorName}</span>
                        <span className="block text-xs text-muted">for {o.customerName}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums text-ink">{formatINR(o.totalPaise)}</span>
                        <StatusPill status={o.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </AdminSection>
          )}

          {results.households.length > 0 && (
            <AdminSection title="Households" aside={<Link href={`/admin/households?q=${encodeURIComponent(q)}`} className="font-semibold text-accent hover:underline">See all in Households</Link>}>
              <ul className="divide-y divide-line">
                {results.households.map((h) => (
                  <li key={h.userId}>
                    <Link href={`/admin/households/${encodeURIComponent(h.userId)}`} className={row}>
                      <span className="min-w-0">
                        <span className="font-medium text-ink">{h.name}</span>
                        <span className="block text-xs text-muted">{h.society} · {h.area}</span>
                      </span>
                      <span className="tabular-nums text-muted">{h.phone}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </AdminSection>
          )}

          {results.vendors.length > 0 && (
            <AdminSection title="Stores" aside={<Link href={`/admin/vendors?q=${encodeURIComponent(q)}`} className="font-semibold text-accent hover:underline">See all in Vendors</Link>}>
              <ul className="divide-y divide-line">
                {results.vendors.map((v) => (
                  <li key={v.id}>
                    <Link href={`/admin/vendors/${v.id}`} className={row}>
                      <span className="min-w-0">
                        <span className="font-medium text-ink">{v.name}</span>
                        <span className="block text-xs text-muted">{v.area}, {v.city}</span>
                      </span>
                      <AdminChip tone={v.status === "active" ? "good" : v.status === "pending" ? "warn" : "bad"}>{v.status}</AdminChip>
                    </Link>
                  </li>
                ))}
              </ul>
            </AdminSection>
          )}

          {results.bookings.length > 0 && (
            <AdminSection title="Bookings" aside={<Link href={`/admin/bookings?q=${encodeURIComponent(q)}`} className="font-semibold text-accent hover:underline">See all in Bookings</Link>}>
              <ul className="divide-y divide-line">
                {results.bookings.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/bookings/${b.id}`} className={row}>
                      <span className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-accent">{b.number}</span>
                        <span className="ml-2 text-ink">{b.vendorName}</span>
                        <span className="block text-xs text-muted">for {b.customerName} · {istDateTimeLabel(b.startsAt)}</span>
                      </span>
                      <BookingStatus status={b.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </AdminSection>
          )}

          {results.tickets.length > 0 && (
            <AdminSection title="Tickets" aside={<Link href={`/admin/tickets?q=${encodeURIComponent(q)}`} className="font-semibold text-accent hover:underline">See all in Tickets</Link>}>
              <ul className="divide-y divide-line">
                {results.tickets.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/tickets?q=${encodeURIComponent(t.number)}`} className={row}>
                      <span className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-accent">{t.number}</span>
                        <span className="ml-2 text-ink">{t.subject}</span>
                        <span className="block text-xs text-muted">from {t.userName}</span>
                      </span>
                      <TicketStatusBadge status={t.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </AdminSection>
          )}
        </div>
      )}
    </AdminPage>
  );
}
