import { redirect } from "next/navigation";
import { listHref, parsePage } from "@/core/admin-lists";
import { getAdminHouseholdList } from "@/features/admin/ops-queries";
import { AdminHouseholdsTable } from "@/features/admin/components/admin-households-table";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { AdminEmpty, AdminFilterBar, AdminPage, AdminPageHeader, FilterSearch, FilterSelect } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Households" };

export default async function AdminHouseholdsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; area?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const rawArea = (sp.area ?? "").trim().slice(0, 80);
  const page = parsePage(sp.page);

  const data = await getAdminHouseholdList({ q: q || undefined, area: rawArea || undefined, page, limit: 25 });
  const area = data.areas.some((a) => a.area === rawArea) ? rawArea : "";
  const filters = { q, area };
  if (page > data.totalPages) redirect(listHref("/admin/households", { ...filters, page: data.totalPages }));
  const filtered = Boolean(q || rawArea);

  return (
    <AdminPage>
      <AdminPageHeader title="Households" description="People who signed in to the RUXs app. Open one to see its address, children, stores, orders, sessions and tickets." />

      <AdminFilterBar action="/admin/households" clearHref="/admin/households" filtered={filtered}>
        <FilterSearch defaultValue={q} placeholder="Name, phone, email, flat, society" label="Search households" />
        <FilterSelect
          name="area"
          label="Area"
          defaultValue={area}
          options={[{ value: "", label: "All areas" }, ...data.areas.map((a) => ({ value: a.area, label: `${a.area}, ${a.city} (${a.n})` }))]}
        />
      </AdminFilterBar>

      <p className="text-sm text-muted" aria-live="polite">
        <span className="font-semibold tabular-nums text-ink">{data.total}</span> {data.total === 1 ? "household" : "households"}
      </p>

      {data.people.length === 0 ? (
        <AdminEmpty
          title={filtered ? "No households match this search" : "No households yet"}
          hint={filtered ? "Check the spelling, try the phone number, or clear the filters." : "Households show here after they finish sign-up in the app."}
        />
      ) : (
        <AdminHouseholdsTable people={data.people} />
      )}

      <AdminPagination page={data.page} totalPages={data.totalPages} totalItems={data.total} limit={data.limit} />
    </AdminPage>
  );
}
