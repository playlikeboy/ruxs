import { redirect } from "next/navigation";
import { formatINR } from "@/core/money";
import { listHref, parsePage, pick } from "@/core/admin-lists";
import { getAdminInvoices, getAdminInvoicePeriods } from "@/features/invoices/queries";
import { getAdminVendorOptions } from "@/features/admin/ops-queries";
import { periodLabel } from "@/features/admin/format";
import { AdminInvoicesTable } from "@/features/invoices/components/admin-invoices-table";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { AdminEmpty, AdminFilterBar, AdminPage, AdminPageHeader, AdminPills, FilterSearch, FilterSelect } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Invoices" };

const STATUSES = ["generated", "sent", "partially_paid", "paid"] as const;
const STATUS_TABS = [
  { v: "", t: "All" },
  { v: "generated", t: "Generated" },
  { v: "sent", t: "Sent" },
  { v: "partially_paid", t: "Part paid" },
  { v: "paid", t: "Paid" },
];

export default async function AdminInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; status?: string; vendor?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status = pick(sp.status, STATUSES);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = parsePage(sp.page);

  const [periods, vendors] = await Promise.all([getAdminInvoicePeriods(), getAdminVendorOptions()]);
  const period = sp.period && periods.includes(sp.period) ? sp.period : "";
  const vendor = vendors.some((v) => v.id === sp.vendor) ? sp.vendor! : "";

  const data = await getAdminInvoices({ period: period || undefined, status: status || undefined, vendorId: vendor || undefined, q: q || undefined, page, limit: 25 });
  const filters = { status, period, vendor, q };
  if (page > data.totalPages) redirect(listHref("/admin/invoices", { ...filters, page: data.totalPages }));
  const filtered = Boolean(period || vendor || q);

  const { chargesPaise, paymentsPaise, closingPaise } = data.stats;
  const collected = chargesPaise > 0 ? `${Math.min(100, Math.round((paymentsPaise / chargesPaise) * 100))}% of charges collected` : "Nothing charged in this view";
  const scope = filtered || status ? "In this view" : "All invoices";

  return (
    <AdminPage>
      <AdminPageHeader title="Invoices" description="Monthly statements each store raises for its households. Totals below follow the filters you set." />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Invoices", value: String(data.total), sub: scope },
          { label: "Charged", value: formatINR(chargesPaise), sub: scope },
          { label: "Collected", value: formatINR(paymentsPaise), sub: collected },
          { label: "Outstanding", value: formatINR(closingPaise), sub: "Closing balance due from households" },
        ].map((k) => (
          <div key={k.label} className="rounded-card border border-line bg-surface p-4">
            <dt className="text-xs font-medium text-muted">{k.label}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums text-ink sm:text-2xl">{k.value}</dd>
            <dd className="mt-0.5 text-xs text-muted">{k.sub}</dd>
          </div>
        ))}
      </dl>

      <AdminPills label="Filter by status" items={STATUS_TABS.map((f) => ({ href: listHref("/admin/invoices", { ...filters, status: f.v }), text: f.t, active: status === f.v }))} />

      <AdminFilterBar action="/admin/invoices" hidden={{ status }} clearHref={listHref("/admin/invoices", { status })} filtered={filtered}>
        <FilterSearch defaultValue={q} placeholder="Invoice number, household, phone, store" label="Search invoices" />
        <FilterSelect name="period" label="Month" defaultValue={period} options={[{ value: "", label: "All months" }, ...periods.map((p) => ({ value: p, label: periodLabel(p) }))]} />
        <FilterSelect name="vendor" label="Store" defaultValue={vendor} options={[{ value: "", label: "All stores" }, ...vendors.map((v) => ({ value: v.id, label: v.name }))]} />
      </AdminFilterBar>

      {data.rows.length === 0 ? (
        <AdminEmpty
          title={filtered || status ? "No invoices match these filters" : "No invoices yet"}
          hint={filtered || status ? "Try another month, store or status, or clear the filters." : "Stores raise invoices at month end for households on a monthly bill."}
        />
      ) : (
        <AdminInvoicesTable rows={data.rows} />
      )}

      <AdminPagination page={data.page} totalPages={data.totalPages} totalItems={data.total} limit={data.limit} />
    </AdminPage>
  );
}
