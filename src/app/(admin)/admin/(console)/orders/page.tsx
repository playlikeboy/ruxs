import { redirect } from "next/navigation";
import { formatINR } from "@/core/money";
import { listHref, parseDay, parsePage, pick } from "@/core/admin-lists";
import { getAdminOrders, getAdminVendorOptions } from "@/features/admin/ops-queries";
import { AdminOrdersList } from "@/features/shop-orders/components/admin-orders-list";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { AdminEmpty, AdminFilterBar, AdminPage, AdminPageHeader, AdminPills, FilterDate, FilterSearch, FilterSelect } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Orders" };

const STATUSES = ["awaiting_payment", "placed", "accepted", "out_for_delivery", "delivered", "cancelled", "rejected"] as const;
const STATUS_TABS = [
  { v: "", t: "All" },
  { v: "placed", t: "New" },
  { v: "accepted", t: "Preparing" },
  { v: "out_for_delivery", t: "On the way" },
  { v: "delivered", t: "Delivered" },
  { v: "cancelled", t: "Cancelled" },
  { v: "rejected", t: "Declined" },
  { v: "awaiting_payment", t: "Unpaid online" },
];
const PAYMENTS = ["cod", "monthly_bill", "online", "refund_due", "failed"] as const;
const PAYMENT_OPTIONS = [
  { value: "", label: "Any payment" },
  { value: "cod", label: "Pay on delivery" },
  { value: "monthly_bill", label: "Monthly bill" },
  { value: "online", label: "Online" },
  { value: "refund_due", label: "Refund due" },
  { value: "failed", label: "Had a failed payment" },
];

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string; vendor?: string; payment?: string; from?: string; to?: string; stuck?: string }>;
}) {
  const sp = await searchParams;
  const status = pick(sp.status, STATUSES);
  const payment = pick(sp.payment, PAYMENTS);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const from = parseDay(sp.from);
  const to = parseDay(sp.to);
  const stuck = sp.stuck === "1";
  const page = parsePage(sp.page);

  const vendors = await getAdminVendorOptions();
  const vendor = vendors.some((v) => v.id === sp.vendor) ? sp.vendor! : "";

  const data = await getAdminOrders({ status: status || undefined, vendorId: vendor || undefined, payment: payment || undefined, from, to, stuck, q: q || undefined, page, limit: 20 });

  const filters = { status, vendor, payment, from, to, stuck: stuck ? "1" : "", q };
  // A page past the end (a stale link, or rows that left the filter) lands on the last page.
  if (page > data.totalPages) redirect(listHref("/admin/orders", { ...filters, page: data.totalPages }));
  const filtered = Boolean(vendor || payment || from || to || stuck || q);

  return (
    <AdminPage>
      <AdminPageHeader
        title="App orders"
        description="Every one-time order placed in the app. Open an order to see its timeline, move it for the store or cancel it. Refunds are paid from Payouts."
      />

      <AdminPills
        label="Filter by status"
        items={STATUS_TABS.map((f) => ({ href: listHref("/admin/orders", { ...filters, status: f.v }), text: f.t, active: status === f.v }))}
      />

      <AdminFilterBar action="/admin/orders" hidden={{ status, stuck: stuck ? "1" : "" }} clearHref={listHref("/admin/orders", { status })} filtered={filtered}>
        <FilterSearch defaultValue={q} placeholder="Order number, household, phone, store, address" label="Search orders" />
        <FilterSelect name="vendor" label="Store" defaultValue={vendor} options={[{ value: "", label: "All stores" }, ...vendors.map((v) => ({ value: v.id, label: v.name }))]} />
        <FilterSelect name="payment" label="Payment" defaultValue={payment} options={PAYMENT_OPTIONS} />
        <FilterDate name="from" label="Placed from" defaultValue={from} />
        <FilterDate name="to" label="Placed to" defaultValue={to} />
      </AdminFilterBar>

      {stuck && (
        <p role="status" className="rounded-control bg-butter px-3 py-2 text-sm text-warn">
          Showing stuck orders: new for over 30 minutes without the store accepting, or still open after their delivery day.
        </p>
      )}

      <p className="text-sm text-muted" aria-live="polite">
        <span className="font-semibold tabular-nums text-ink">{data.total}</span> {data.total === 1 ? "order" : "orders"}
        {data.total > 0 && (
          <>
            {" "}
            · <span className="font-semibold tabular-nums text-ink">{formatINR(data.totalPaise)}</span> total value
          </>
        )}
      </p>

      {data.orders.length === 0 ? (
        <AdminEmpty
          title={filtered || status ? "No orders match these filters" : "No app orders yet"}
          hint={filtered || status ? "Try a wider date range, another status, or clear the filters." : "Orders show here as soon as a household checks out in the app."}
        />
      ) : (
        <AdminOrdersList orders={data.orders} />
      )}

      <AdminPagination page={data.page} totalPages={data.totalPages} totalItems={data.total} limit={data.limit} />
    </AdminPage>
  );
}
