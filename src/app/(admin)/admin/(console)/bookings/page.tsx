import { redirect } from "next/navigation";
import { listHref, parseDay, parsePage, pick } from "@/core/admin-lists";
import { getAdminBookingList, getAdminVendorOptions } from "@/features/admin/ops-queries";
import { AdminBookingsList } from "@/features/bookings/components/admin-bookings-list";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { AdminEmpty, AdminFilterBar, AdminPage, AdminPageHeader, AdminPills, FilterDate, FilterSearch, FilterSelect } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Bookings" };

const STATUSES = ["confirmed", "held", "done", "no_show", "cancelled", "refund_due"] as const;
const STATUS_TABS = [
  { v: "", t: "All" },
  { v: "confirmed", t: "Upcoming" },
  { v: "held", t: "Awaiting payment" },
  { v: "done", t: "Completed" },
  { v: "no_show", t: "Missed" },
  { v: "cancelled", t: "Cancelled" },
  { v: "refund_due", t: "Refund due" },
];

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string; vendor?: string; from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const status = pick(sp.status, STATUSES);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const from = parseDay(sp.from);
  const to = parseDay(sp.to);
  const page = parsePage(sp.page);

  const providers = await getAdminVendorOptions("booking");
  const vendor = providers.some((v) => v.id === sp.vendor) ? sp.vendor! : "";

  const data = await getAdminBookingList({ status: status || undefined, vendorId: vendor || undefined, from, to, q: q || undefined, page, limit: 20 });
  const filters = { status, vendor, from, to, q };
  if (page > data.totalPages) redirect(listHref("/admin/bookings", { ...filters, page: data.totalPages }));
  const filtered = Boolean(vendor || from || to || q);

  return (
    <AdminPage>
      <AdminPageHeader
        title="Bookings"
        description="Sessions with trainers, mehndi artists and physiotherapists. Providers confirm, close and cancel sessions from their own panel; refunds are paid from Payouts."
      />

      <AdminPills
        label="Filter by status"
        items={STATUS_TABS.map((f) => ({ href: listHref("/admin/bookings", { ...filters, status: f.v }), text: f.t, active: status === f.v }))}
      />

      <AdminFilterBar action="/admin/bookings" hidden={{ status }} clearHref={listHref("/admin/bookings", { status })} filtered={filtered}>
        <FilterSearch defaultValue={q} placeholder="Booking number, provider, household, phone, service" label="Search bookings" />
        <FilterSelect name="vendor" label="Provider" defaultValue={vendor} options={[{ value: "", label: "All providers" }, ...providers.map((v) => ({ value: v.id, label: v.name }))]} />
        <FilterDate name="from" label="Session from" defaultValue={from} />
        <FilterDate name="to" label="Session to" defaultValue={to} />
      </AdminFilterBar>

      <p className="text-sm text-muted" aria-live="polite">
        <span className="font-semibold tabular-nums text-ink">{data.total}</span> {data.total === 1 ? "booking" : "bookings"}
      </p>

      {data.rows.length === 0 ? (
        <AdminEmpty
          title={filtered || status ? "No bookings match these filters" : "No bookings yet"}
          hint={filtered || status ? "Try a wider date range, another status, or clear the filters." : "Sessions show here when a household books a provider in the app."}
        />
      ) : (
        <AdminBookingsList rows={data.rows} />
      )}

      <AdminPagination page={data.page} totalPages={data.totalPages} totalItems={data.total} limit={data.limit} />
    </AdminPage>
  );
}
