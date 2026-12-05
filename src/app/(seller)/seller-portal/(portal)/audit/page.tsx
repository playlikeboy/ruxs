import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { ExportCsvLink, exportCsvHref } from "@/components/ui/export-csv-link";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { requireSeller } from "@/features/store/seller-auth";
import { getAdminStoreAudit, getAdminStoreAuditFacets } from "@/features/store/admin-queries";
import { parsePage, parseSearch } from "@/features/store/schemas";
import { AuditList, auditTitle } from "@/features/store/seller-components/audit-list";
import { FilterPills, hrefWith } from "@/features/store/seller-components/filter-pills";
import { PAGE, PageHeader, panelLink, selectInput } from "@/features/store/seller-components/seller-ui";

export const metadata = { title: "Audit log" };

const ENTITIES: { v: string; t: string }[] = [
  { v: "", t: "Everything" },
  { v: "order", t: "Orders" },
  { v: "product", t: "Products" },
  { v: "stock", t: "Stock" },
  { v: "return", t: "Returns" },
  { v: "review", t: "Reviews" },
  { v: "coupon", t: "Coupons" },
  { v: "collection", t: "Collections" },
  { v: "category", t: "Categories" },
  { v: "zone", t: "Shipping zones" },
  { v: "partner", t: "Partners" },
  { v: "settings", t: "Settings" },
  { v: "export", t: "Exports" },
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async function SellerAuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeller();
  const sp = await searchParams;
  const raw = parseSearch(sp.entity);
  const entity = ENTITIES.some((e) => e.v === raw) ? raw : "";
  const entityId = parseSearch(sp.id);
  const actor = parseSearch(sp.actor);
  const action = parseSearch(sp.action);
  const from = DAY.test(parseSearch(sp.from)) ? parseSearch(sp.from) : "";
  const to = DAY.test(parseSearch(sp.to)) ? parseSearch(sp.to) : "";
  const page = parsePage(sp.page);
  const base = "/seller-portal/audit";
  const [list, facets] = await Promise.all([
    getAdminStoreAudit({ entity: entity || undefined, entityId: entityId || undefined, actor: actor || undefined, action: action || undefined, from: from || undefined, to: to || undefined, page }),
    getAdminStoreAuditFacets(),
  ]);
  const keep = { actor, action, from, to, id: entityId };
  if (list.rows.length === 0 && list.total > 0 && page > 1) {
    redirect(hrefWith(base, { ...keep, entity: entity || undefined, page: list.totalPages > 1 ? String(list.totalPages) : undefined }));
  }
  const narrowed = Boolean(entity || entityId || actor || action || from || to);
  const backwards = from && to && from > to;

  return (
    <div className={PAGE}>
      <PageHeader
        title="Audit log"
        description="Every change made in the seller portal, and every automatic forward, newest first. Entries are never edited or removed. Times are India time."
        actions={<ExportCsvLink size="sm" href={exportCsvHref("/seller-portal/export/audit", { ...keep, entity })} count={list.total} />}
      />
      <FilterPills label="Filter by what changed" current={entity} items={ENTITIES.map((e) => ({ value: e.v, text: e.t, href: hrefWith(base, { ...keep, entity: e.v || undefined }) }))} />

      <form action={base} className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-surface p-3">
        {entity && <input type="hidden" name="entity" value={entity} />}
        {entityId && <input type="hidden" name="id" value={entityId} />}
        <label className="block text-xs font-medium text-muted">
          Who
          <select name="actor" defaultValue={actor} className={`${selectInput} mt-1 block`}>
            <option value="">Anyone</option>
            {facets.actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.id === "system" ? "The system" : (a.name ?? a.id)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-muted">
          Action
          <select name="action" defaultValue={action} className={`${selectInput} mt-1 block`}>
            <option value="">Any action</option>
            {facets.actions.map((a) => (
              <option key={a} value={a}>
                {auditTitle(a)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-muted">
          From
          <input type="date" name="from" defaultValue={from} max={to || undefined} className={`${selectInput} mt-1 block`} />
        </label>
        <label className="block text-xs font-medium text-muted">
          To
          <input type="date" name="to" defaultValue={to} min={from || undefined} className={`${selectInput} mt-1 block`} />
        </label>
        <button type="submit" className={buttonClass("secondary", "md")}>
          Apply
        </button>
        {narrowed && (
          <Link href={base} className={`${panelLink} inline-flex min-h-11 items-center px-1`}>
            Clear all filters
          </Link>
        )}
      </form>

      {backwards && (
        <p role="alert" className="rounded-[10px] bg-blush px-3 py-2 text-sm font-medium text-bad">
          The From date is after the To date, so nothing can match.
        </p>
      )}
      {entityId && (
        <p className="text-sm text-muted">
          Showing one record only.{" "}
          <Link href={hrefWith(base, { ...keep, id: undefined, entity: entity || undefined })} className="font-semibold text-accent hover:underline">
            Show all
          </Link>
        </p>
      )}
      <p className="text-xs tabular-nums text-muted" aria-live="polite">
        {list.total} {list.total === 1 ? "entry" : "entries"}
        {narrowed ? " match" : ""}
      </p>
      <div className="rounded-card border border-line bg-surface">
        <AuditList rows={list.rows} empty={narrowed ? "Nothing recorded for these filters." : "Nothing recorded yet. Changes show up here as the team works."} />
      </div>
      <AdminPagination page={list.page} totalPages={list.totalPages} totalItems={list.total} limit={list.pageSize} />
    </div>
  );
}
