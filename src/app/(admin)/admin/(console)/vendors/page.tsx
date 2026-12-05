import Link from "next/link";
import { Plus, Search, Store, X } from "lucide-react";
import { getAdminVendorList } from "@/features/admin/queries";
import { AdminVendorsTable } from "@/features/admin/components/admin-vendors-table";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { getCategories } from "@/features/platform/queries";
import { parseVendorSort } from "@/core/vendor-admin";
import { VENDOR_TYPE_INFO, isVendorType } from "@/core/vendor-types";

export const metadata = { title: "Vendors" };

const STATUS_FILTERS = [
  { v: "", label: "All stores", key: "total" as const },
  { v: "active", label: "Active", key: "active" as const },
  { v: "pending", label: "Pending review", key: "pending" as const },
  { v: "suspended", label: "Suspended", key: "suspended" as const },
];

/** Builds a vendor-list URL, keeping only the filters that are set. */
function vendorsHref(filters: { q?: string; status?: string; categoryId?: string; type?: string; area?: string; sort?: string }) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.type) params.set("type", filters.type);
  if (filters.area) params.set("area", filters.area);
  if (filters.sort && filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.q) params.set("q", filters.q);
  const qs = params.toString();
  return qs ? `/admin/vendors?${qs}` : "/admin/vendors";
}

export default async function AdminVendorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; categoryId?: string; type?: string; area?: string; sort?: string; page?: string }>;
}) {
  const { q: rawQ = "", status: rawStatus = "", categoryId = "", type: rawType = "", area = "", sort: rawSort, page } = await searchParams;
  const q = rawQ.trim().slice(0, 100);
  const status = STATUS_FILTERS.some((s) => s.v === rawStatus) ? rawStatus : "";
  const type = isVendorType(rawType) ? rawType : "";
  const sort = parseVendorSort(rawSort);

  // Categories come from platform settings, so stores in admin-added categories stay filterable.
  const [{ rows, counts, types, areas, total, totalPages, limit, page: currentPage }, categories] = await Promise.all([
    getAdminVendorList({
      q: q || undefined,
      status: status || undefined,
      categoryId: categoryId || undefined,
      vendorType: type || undefined,
      area: area || undefined,
      sort,
      page: Math.max(1, parseInt(page ?? "1", 10) || 1),
      limit: 20,
    }),
    getCategories(),
  ]);
  const hasFilters = Boolean(q || status || categoryId || type || area);
  const current = { q, status, categoryId, type, area, sort };
  const selectCls = "mt-1 h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 sm:text-sm";

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-ink text-xs font-bold text-white" aria-hidden="true">
              <Store className="h-4 w-4" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Vendor stores</h1>
          </div>
          <p className="mt-1 text-sm text-muted">Every store and provider on RUXs. Open one to manage its details, login, team, catalogue and status.</p>
        </div>

        <Link
          href="/admin/vendors/new"
          className="flex h-11 items-center gap-2 rounded-control bg-accent px-4 text-sm font-bold text-white shadow-2xs transition hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New vendor</span>
        </Link>
      </div>

      {/* Search, filters and sort: one GET form, so every combination is a shareable URL */}
      <form role="search" aria-label="Find vendors" className="space-y-3 rounded-card border border-line bg-surface p-3 sm:p-4">
        {status && <input type="hidden" name="status" value={status} />}
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              name="q"
              defaultValue={q}
              maxLength={100}
              placeholder="Name, phone, area, city or login ID"
              aria-label="Search vendors"
              className="h-11 w-full rounded-control border border-line bg-surface pl-9 pr-3 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 sm:text-sm"
            />
          </div>
          <button type="submit" className="inline-flex h-11 shrink-0 items-center rounded-control bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Apply
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <label className="block text-xs font-medium text-muted">
            Type
            <select name="type" defaultValue={type} className={selectCls}>
              <option value="">All types</option>
              {types
                .filter((t) => isVendorType(t.vendorType))
                .map((t) => (
                  <option key={t.vendorType} value={t.vendorType}>
                    {VENDOR_TYPE_INFO[t.vendorType as keyof typeof VENDOR_TYPE_INFO].label} ({t.count})
                  </option>
                ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-muted">
            Category
            <select name="categoryId" defaultValue={categoryId} className={selectCls}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-muted">
            Area
            <select name="area" defaultValue={area} className={selectCls}>
              <option value="">All areas</option>
              {areas.map((a) => (
                <option key={`${a.city}/${a.area}`} value={a.area}>
                  {a.area}, {a.city} ({a.count})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-muted">
            Sort
            <select name="sort" defaultValue={sort} className={selectCls}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A to Z</option>
              <option value="name_desc">Name Z to A</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <nav aria-label="Filter by status" className="-mx-1 flex max-w-full items-center gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
            {STATUS_FILTERS.map((s) => {
              const active = status === s.v;
              return (
                <Link
                  key={s.label}
                  href={vendorsHref({ ...current, status: s.v })}
                  aria-current={active ? "page" : undefined}
                  className={
                    "inline-flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-9 sm:text-xs " +
                    (active ? "border-ink bg-ink text-white" : "border-line bg-surface text-muted hover:border-ink/40 hover:text-ink")
                  }
                >
                  {s.label} <span className="ml-1 tabular-nums opacity-80">{counts[s.key]}</span>
                </Link>
              );
            })}
          </nav>
          {hasFilters && (
            <Link href={vendorsHref({ sort })} className="inline-flex min-h-11 items-center gap-1 rounded-control text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <X className="h-4 w-4" aria-hidden="true" /> Clear filters
            </Link>
          )}
        </div>
      </form>

      <p className="text-sm text-muted" aria-live="polite">
        <span className="font-semibold tabular-nums text-ink">{total}</span> {total === 1 ? "store" : "stores"}
        {hasFilters ? " match" : " in total"}
        {q ? <> for &ldquo;{q}&rdquo;</> : null}
      </p>

      {/* Main Vendor Data Table */}
      {rows.length === 0 ? (
        <div className="space-y-3 rounded-card border border-line bg-surface p-12 text-center text-sm text-muted">
          <Store className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
          <p className="font-semibold text-ink">No vendor stores found</p>
          <p className="mx-auto max-w-sm text-xs text-muted">
            {q
              ? <>No stores match &ldquo;{q}&rdquo; with the selected filters.</>
              : hasFilters
                ? "No stores match the selected filters."
                : "Add the first store to start onboarding merchants."}
          </p>
          <Link
            href={hasFilters ? vendorsHref({ sort }) : "/admin/vendors/new"}
            className="inline-flex min-h-10 items-center rounded-control border border-line px-3.5 text-xs font-semibold text-ink transition hover:bg-bg"
          >
            {hasFilters ? "Clear filters" : "Add vendor"}
          </Link>
        </div>
      ) : (
        <AdminVendorsTable rows={rows} />
      )}

      {/* Pagination */}
      <AdminPagination
        page={currentPage}
        totalPages={totalPages}
        totalItems={total}
        limit={limit}
      />
    </div>
  );
}
