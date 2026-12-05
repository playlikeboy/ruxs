import Link from "next/link";
import { redirect } from "next/navigation";
import { listHref, parsePage, pick } from "@/core/admin-lists";
import { ADMIN_ACTIVITY_ENTITIES, getAdminActivity } from "@/features/admin/ops-queries";
import { istDateTimeYearLabel } from "@/features/admin/format";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { AdminEmpty, AdminPage, AdminPageHeader, AdminPills, adminTable } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Activity log" };

const ENTITY: Record<string, string> = {
  shop_order: "Order",
  booking: "Booking",
  ticket: "Ticket",
  household: "Household",
  kids_provider: "Kids provider",
  kids_review: "Kids review",
  kids_service: "Kids class",
  kids_workshop: "Kids workshop",
  home_banner: "Home slide",
  platform_admin: "Admin access",
  platform_settings: "Settings",
  vendor: "Store",
  application: "Application",
};

const TABS = [
  { v: "", t: "Everything" },
  { v: "shop_order", t: "Orders" },
  { v: "booking", t: "Bookings" },
  { v: "ticket", t: "Tickets" },
  { v: "household", t: "Households" },
  { v: "kids_provider", t: "Kids vetting" },
  { v: "kids_review", t: "Kids reviews" },
  { v: "vendor", t: "Stores" },
  { v: "home_banner", t: "Home slides" },
  { v: "platform_admin", t: "Admin access" },
  { v: "platform_settings", t: "Settings" },
];

/** Where the thing an entry is about lives in the console, when it has a page. */
function entityHref(entity: string, id: string | null): string | null {
  if (!id) return null;
  if (entity === "shop_order") return `/admin/orders/${id}`;
  if (entity === "booking") return `/admin/bookings/${id}`;
  if (entity === "household") return `/admin/households/${encodeURIComponent(id)}`;
  if (entity === "vendor" || entity === "kids_provider") return `/admin/vendors/${id}`;
  return null;
}

/** "shop_order.cancel" → "cancel"; "ticket.in_progress" → "in progress". */
const verb = (action: string) => action.slice(action.indexOf(".") + 1).replaceAll("_", " ");

function detail(data: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof data.from === "string" && typeof data.to === "string") parts.push(`${data.from.replaceAll("_", " ")} → ${data.to.replaceAll("_", " ")}`);
  if (Array.isArray(data.changes)) parts.push(...data.changes.filter((c): c is string => typeof c === "string"));
  if (typeof data.assignee === "string") parts.push(`to ${data.assignee}`);
  if (data.assignee === null && "assigneeId" in data) parts.push("owner removed");
  if (typeof data.email === "string") parts.push(data.email);
  if (typeof data.reason === "string") parts.push(`Reason: ${data.reason}`);
  if (typeof data.note === "string") parts.push(`Note: ${data.note}`);
  if (data.refundDue === true) parts.push("refund now due");
  return parts.join(" · ");
}

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<{ entity?: string; page?: string }> }) {
  const sp = await searchParams;
  const entity = pick(sp.entity, ADMIN_ACTIVITY_ENTITIES);
  const page = parsePage(sp.page);
  const data = await getAdminActivity({ entity: entity || undefined, page, limit: 40 });
  if (page > data.totalPages) redirect(listHref("/admin/activity", { entity, page: data.totalPages }));

  return (
    <AdminPage>
      <AdminPageHeader title="Activity log" description="What admins changed in this console, who did it, when and why. Entries can't be edited or deleted." />

      <AdminPills label="Filter by area" items={TABS.map((f) => ({ href: listHref("/admin/activity", { entity: f.v }), text: f.t, active: entity === f.v }))} />

      {data.rows.length === 0 ? (
        <AdminEmpty title="Nothing recorded yet" hint="Cancelling an order, working a ticket, vetting a provider, hiding a review and changing admins or slides all leave an entry here." />
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {data.rows.map((r) => {
              const href = entityHref(r.entity, r.entityId);
              const label = typeof r.data.label === "string" ? r.data.label : (r.entityId ?? "");
              return (
                <li key={r.id} className="rounded-card border border-line bg-surface p-4 text-sm">
                  <p className="font-semibold text-ink">
                    {ENTITY[r.entity] ?? r.entity} · {verb(r.action)}
                  </p>
                  <p className="mt-0.5 break-words text-ink">{href ? <Link href={href} className="text-accent hover:underline">{label}</Link> : label}</p>
                  {detail(r.data) && <p className="mt-1 break-words text-muted">{detail(r.data)}</p>}
                  <p className="mt-2 break-all border-t border-line/60 pt-2 text-xs text-muted">
                    {r.actor} · {istDateTimeYearLabel(r.createdAt)}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className={`hidden md:block ${adminTable.wrap}`}>
            <table className={`${adminTable.table} min-w-[820px]`}>
              <thead className={adminTable.head}>
                <tr>
                  <th scope="col" className={adminTable.th}>When</th>
                  <th scope="col" className={adminTable.th}>Admin</th>
                  <th scope="col" className={adminTable.th}>Action</th>
                  <th scope="col" className={adminTable.th}>On</th>
                  <th scope="col" className={adminTable.th}>Details</th>
                </tr>
              </thead>
              <tbody className={adminTable.body}>
                {data.rows.map((r) => {
                  const href = entityHref(r.entity, r.entityId);
                  const label = typeof r.data.label === "string" ? r.data.label : (r.entityId ?? "");
                  return (
                    <tr key={r.id} className={adminTable.row}>
                      <td className={`${adminTable.td} whitespace-nowrap text-muted`}>{istDateTimeYearLabel(r.createdAt)}</td>
                      <td className={`${adminTable.td} max-w-[200px] break-all text-muted`}>{r.actor}</td>
                      <td className={`${adminTable.td} whitespace-nowrap font-medium text-ink`}>
                        {ENTITY[r.entity] ?? r.entity} · {verb(r.action)}
                      </td>
                      <td className={`${adminTable.td} max-w-[220px] break-words`}>{href ? <Link href={href} className="text-accent hover:underline">{label}</Link> : label}</td>
                      <td className={`${adminTable.td} max-w-[320px] break-words text-muted`}>{detail(r.data)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <AdminPagination page={data.page} totalPages={data.totalPages} totalItems={data.total} limit={data.limit} />
    </AdminPage>
  );
}
