import Link from "next/link";
import { redirect } from "next/navigation";
import { FileUp, Plus, Search } from "lucide-react";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { requireSeller } from "@/features/store/seller-auth";
import { ADMIN_PRODUCT_SORTS, getAdminStoreProducts, type AdminProductSort } from "@/features/store/queries";
import { parsePage, parseProductFilter, parseSearch } from "@/features/store/schemas";
import type { AdminStoreProductFilter } from "@/features/store/types";
import { ExportProductsButton } from "@/features/store/seller-components/csv-tools";
import { FilterPills, hrefWith } from "@/features/store/seller-components/filter-pills";
import { ProductList } from "@/features/store/seller-components/product-list";
import { EmptyNote, PAGE, PageHeader, panelLink, searchInput, selectInput } from "@/features/store/seller-components/seller-ui";

export const metadata = { title: "Products" };

const FILTERS: { v: AdminStoreProductFilter; t: string }[] = [
  { v: "all", t: "All" },
  { v: "active", t: "Live" },
  { v: "inactive", t: "Hidden" },
  { v: "low", t: "Low stock" },
  { v: "out", t: "Out of stock" },
  { v: "archived", t: "Archived" },
];

const SORTS: { v: AdminProductSort; t: string }[] = [
  { v: "updated", t: "Recently changed" },
  { v: "name", t: "Name A to Z" },
  { v: "price_asc", t: "Price: low to high" },
  { v: "price_desc", t: "Price: high to low" },
  { v: "stock_asc", t: "Stock: least first" },
  { v: "stock_desc", t: "Stock: most first" },
];

export default async function SellerProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeller();
  const sp = await searchParams;
  const q = parseSearch(sp.q);
  const filter = parseProductFilter(sp.filter);
  const page = parsePage(sp.page);
  const rawCat = parseSearch(sp.category);

  const rawSort = parseSearch(sp.sort);
  const sort = (ADMIN_PRODUCT_SORTS as readonly string[]).includes(rawSort) ? (rawSort as AdminProductSort) : "updated";
  const base = "/seller-portal/products";

  const list = await getAdminStoreProducts({ q, filter, category: rawCat || null, page, sort });
  const category = list.categories.some((c) => c.id === rawCat) ? rawCat : "";
  const keep = { q, category, sort: sort === "updated" ? undefined : sort };
  // A page past the end (a stale link, or the last row of a page just archived) lands on the last page.
  if (list.rows.length === 0 && list.total > 0 && page > 1) {
    redirect(hrefWith(base, { ...keep, filter: filter === "all" ? undefined : filter, page: list.totalPages > 1 ? String(list.totalPages) : undefined }));
  }
  const narrowed = Boolean(q || category || filter !== "all");

  return (
    <div className={PAGE}>
      <PageHeader
        title="Products"
        description="Archive a product to take it down. Orders keep their own copy of the name and price."
        actions={
          <>
            <ExportProductsButton filters={{ q, category, filter: filter === "all" ? undefined : filter }} count={list.total} />
            <ButtonLink href={`${base}/import`} variant="secondary" size="sm">
              <FileUp className="h-4 w-4" aria-hidden="true" /> Import and bulk stock
            </ButtonLink>
            <ButtonLink href={`${base}/new`} size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" /> New product
            </ButtonLink>
          </>
        }
      />

      <form role="search" className="flex flex-wrap items-center gap-2" action={base}>
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input name="q" type="search" defaultValue={q} placeholder="Name, SKU or brand" aria-label="Search products" className={searchInput} />
        </div>
        <select name="category" defaultValue={category} aria-label="Category" className={selectInput}>
          <option value="">All categories</option>
          {list.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select name="sort" defaultValue={sort} aria-label="Sort by" className={selectInput}>
          {SORTS.map((s) => (
            <option key={s.v} value={s.v}>
              {s.t}
            </option>
          ))}
        </select>
        {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
        <button type="submit" className={buttonClass("secondary", "md")}>
          Apply
        </button>
        {(q || category) && (
          <Link href={hrefWith(base, { sort: keep.sort, filter: filter === "all" ? undefined : filter })} className={`${panelLink} inline-flex min-h-11 items-center px-1`}>
            Clear search
          </Link>
        )}
      </form>

      <FilterPills
        label="Filter products"
        current={filter}
        items={FILTERS.map((f) => ({
          value: f.v,
          text: f.t,
          count: list.counts[f.v],
          href: hrefWith(base, { ...keep, filter: f.v === "all" ? undefined : f.v }),
        }))}
      />

      {list.rows.length === 0 ? (
        <EmptyNote
          title="No products here"
          body={narrowed ? "Nothing matches. Try another search or filter." : "Add the first product, or import a spreadsheet of them."}
          action={
            narrowed ? undefined : (
              <ButtonLink href={`${base}/new`} size="sm">
                <Plus className="h-4 w-4" aria-hidden="true" /> New product
              </ButtonLink>
            )
          }
        />
      ) : (
        <ProductList key={`${filter}:${list.page}:${sort}:${q}:${category}`} rows={list.rows} base={base} />
      )}

      <AdminPagination page={list.page} totalPages={list.totalPages} totalItems={list.total} limit={list.pageSize} />
    </div>
  );
}
