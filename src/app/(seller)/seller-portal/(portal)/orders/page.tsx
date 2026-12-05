import Link from "next/link";
import { Search } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { parseDay, parseOrderSort, parsePaymentMode, STORE_ORDER_SORT_LABELS, STORE_ORDER_SORTS } from "@/core/store-ops";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { requireSeller } from "@/features/store/seller-auth";
import { parseOrderFilter, parsePage, parseSearch } from "@/features/store/schemas";
import { getSellerOrders } from "@/features/store/seller-orders";
import type { AdminStoreOrderFilter } from "@/features/store/types";
import { ExportOrdersButton } from "@/features/store/seller-components/csv-tools";
import { FilterPills, hrefWith } from "@/features/store/seller-components/filter-pills";
import { StoreOrdersList } from "@/features/store/seller-components/orders-list";
import { EmptyNote, PAGE, PageHeader, searchInput } from "@/features/store/seller-components/seller-ui";

export const metadata = { title: "Orders" };

const FILTERS: { v: AdminStoreOrderFilter; t: string }[] = [
  { v: "open", t: "Open" },
  { v: "placed", t: "New" },
  { v: "to_forward", t: "Not forwarded" },
  { v: "packed", t: "Packed" },
  { v: "out_for_delivery", t: "Out for delivery" },
  { v: "awaiting_payment", t: "Awaiting payment" },
  { v: "refund_due", t: "Refund due" },
  { v: "delivered", t: "Delivered" },
  { v: "cancelled", t: "Cancelled" },
  { v: "returned", t: "Returned" },
  { v: "all", t: "All" },
];

const field = "min-h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";
const fieldLabel = "mb-1 block text-xs font-medium text-muted";

export default async function SellerOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeller();
  const sp = await searchParams;
  const status = parseOrderFilter(sp.status);
  const q = parseSearch(sp.q);
  const page = parsePage(sp.page);
  const payment = parsePaymentMode(sp.pay);
  const sort = parseOrderSort(sp.sort);
  const from = parseDay(sp.from);
  const to = parseDay(sp.to);
  const late = sp.late === "1";
  const partnerRaw = parseSearch(sp.partner);
  const list = await getSellerOrders({ status, q, page, payment, sort, from, to, late, partner: partnerRaw || "all" });
  // An id that names no partner is dropped, so the form never shows a filter it cannot explain.
  const partner = partnerRaw === "none" || list.partners.some((p) => p.id === partnerRaw) ? partnerRaw : "";
  const base = "/seller-portal/orders";
  const keep = {
    q: q || undefined,
    pay: payment === "all" ? undefined : payment,
    partner: partner || undefined,
    from: from || undefined,
    to: to || undefined,
    sort: sort === "newest" ? undefined : sort,
  };
  const statusParam = status === "open" ? undefined : status;
  const narrowed = !!(q || keep.pay || keep.partner || keep.from || keep.to);
  const moreOpen = !!(keep.pay || keep.partner || keep.from || keep.to || keep.sort);
  const promise = `${list.dispatchDays} ${list.dispatchDays === 1 ? "day" : "days"}`;

  return (
    <div className={PAGE}>
      <PageHeader
        title="Orders"
        description="Pack new orders, forward them to a partner, hand them to delivery and settle refunds."
        // Same parameter names as this page's own URL, so the file holds exactly the orders listed below.
        actions={<ExportOrdersButton filters={{ ...keep, sort: undefined, status, late: late ? "1" : undefined }} count={list.total} />}
      />

      <form role="search" action={base} className="space-y-3">
        {statusParam && <input type="hidden" name="status" value={statusParam} />}
        {late && <input type="hidden" name="late" value="1" />}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input name="q" type="search" defaultValue={q} placeholder="Order number, name, phone, PIN or tracking" aria-label="Search orders" className={searchInput} />
          </div>
          <button type="submit" className={buttonClass("secondary", "md")}>
            Search
          </button>
          {(narrowed || keep.sort) && (
            <Link href={hrefWith(base, { status: statusParam, late: late ? "1" : undefined })} className={buttonClass("ghost", "md")}>
              Clear
            </Link>
          )}
        </div>
        <details open={moreOpen} className="group rounded-card border border-line bg-surface">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-card px-4 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
            <span>
              Payment, partner, dates and sorting
              {moreOpen && <span className="ml-2 text-xs font-normal text-muted">in use</span>}
            </span>
            <span className="text-xs text-muted group-open:hidden">Show</span>
            <span className="hidden text-xs text-muted group-open:inline">Hide</span>
          </summary>
          <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="of-pay" className={fieldLabel}>Payment</label>
              <select id="of-pay" name="pay" defaultValue={payment === "all" ? "" : payment} className={field}>
                <option value="">Any payment</option>
                <option value="cod">Cash on delivery</option>
                <option value="online">Online</option>
              </select>
            </div>
            <div>
              <label htmlFor="of-partner" className={fieldLabel}>Partner</label>
              <select id="of-partner" name="partner" defaultValue={partner} className={field}>
                <option value="">Any partner</option>
                <option value="none">Not forwarded</option>
                {list.partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.isActive ? "" : " (off)"}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="of-from" className={fieldLabel}>Ordered from</label>
              <input id="of-from" name="from" type="date" defaultValue={from} className={field} />
            </div>
            <div>
              <label htmlFor="of-to" className={fieldLabel}>Ordered until</label>
              <input id="of-to" name="to" type="date" defaultValue={to} className={field} />
            </div>
            <div>
              <label htmlFor="of-sort" className={fieldLabel}>Sort</label>
              <select id="of-sort" name="sort" defaultValue={sort === "newest" ? "" : sort} className={field}>
                {STORE_ORDER_SORTS.map((s) => (
                  <option key={s} value={s === "newest" ? "" : s}>
                    {STORE_ORDER_SORT_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
              <button type="submit" className={buttonClass("dark", "md")}>
                Apply filters
              </button>
              <span className="ml-3 text-xs text-muted">Dates are India time.</span>
            </div>
          </div>
        </details>
      </form>

      <div className="space-y-2">
        <FilterPills
          label="Filter by status"
          current={status}
          items={FILTERS.map((f) => ({
            value: f.v,
            text: f.t,
            count: list.counts[f.v],
            href: hrefWith(base, { ...keep, status: f.v === "open" ? undefined : f.v }),
          }))}
        />
        {(list.lateCount > 0 || late) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {late ? (
              <>
                <span className="font-semibold text-bad">Showing only late orders.</span>
                <Link href={hrefWith(base, { ...keep, status: statusParam })} className="inline-flex min-h-9 items-center font-semibold text-accent hover:underline">
                  Show every order
                </Link>
              </>
            ) : (
              <>
                <span className="text-ink">
                  <span className="font-semibold tabular-nums text-bad">{list.lateCount}</span> open {list.lateCount === 1 ? "order is" : "orders are"} late.
                </span>
                <Link href={hrefWith(base, { ...keep, late: "1", sort: "oldest" })} className="inline-flex min-h-9 items-center font-semibold text-accent hover:underline">
                  Show late orders
                </Link>
              </>
            )}
            <span className="text-xs text-muted">Late means not dispatched within {promise} of the order, or not delivered within its delivery estimate.</span>
          </p>
        )}
      </div>

      {list.rows.length === 0 ? (
        <EmptyNote
          title="No orders here"
          body={
            narrowed
              ? "Nothing matches that search and those filters. Clear them, or try another status."
              : late
                ? "No late orders. Everything open is inside its promise."
                : status === "open"
                  ? "Nothing to pack or deliver right now."
                  : "No orders with this status. Try another filter."
          }
          action={
            narrowed ? (
              <Link href={hrefWith(base, { status: statusParam })} className={buttonClass("secondary", "sm")}>
                Clear search and filters
              </Link>
            ) : undefined
          }
        />
      ) : (
        // Keyed by the result set so ticks never carry over to another page or filter.
        <StoreOrdersList key={`${status}:${q}:${list.page}:${payment}:${partner}:${from}:${to}:${sort}:${late}`} rows={list.rows} partners={list.partners.filter((p) => p.isActive)} />
      )}

      <AdminPagination page={list.page} totalPages={list.totalPages} totalItems={list.total} limit={list.pageSize} />
    </div>
  );
}
