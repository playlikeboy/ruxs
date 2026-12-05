import { redirect } from "next/navigation";
import { ExportCsvLink, exportCsvHref } from "@/components/ui/export-csv-link";
import { listHref, parsePage, pick } from "@/core/admin-lists";
import { TICKET_CATEGORIES } from "@/core/tickets";
import { getAdminAssignees, getAdminTicketList } from "@/features/admin/ops-queries";
import { AdminTicketCard } from "@/features/support/components/admin-ticket-card";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { AdminEmpty, AdminFilterBar, AdminPage, AdminPageHeader, AdminPills, FilterSearch, FilterSelect } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Tickets" };

const STATUSES = ["active", "open", "in_progress", "resolved", "closed"] as const;
const PRIORITIES = ["urgent", "high", "medium", "low"] as const;

export default async function AdminTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; priority?: string; owner?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const status = pick(sp.status, STATUSES);
  const priority = pick(sp.priority, PRIORITIES);
  const category = sp.category && sp.category in TICKET_CATEGORIES ? sp.category : "";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = parsePage(sp.page);

  const assignees = await getAdminAssignees();
  const me = assignees.find((a) => a.isMe);
  const owner = sp.owner === "none" || assignees.some((a) => a.id === sp.owner) ? sp.owner! : sp.owner === "me" && me ? me.id : "";

  const data = await getAdminTicketList({ status: status || undefined, priority: priority || undefined, category: category || undefined, assigneeId: owner || undefined, q: q || undefined, page, limit: 20 });
  const filters = { status, priority, category, owner, q };
  if (page > data.totalPages) redirect(listHref("/admin/tickets", { ...filters, page: data.totalPages }));
  const filtered = Boolean(priority || category || owner || q);
  const c = data.counts;
  const all = Object.values(c).reduce((a, b) => a + b, 0);

  const tabs = [
    { v: "", t: "All", n: all },
    { v: "active", t: "Needs work", n: (c.open ?? 0) + (c.in_progress ?? 0) },
    { v: "open", t: "Open", n: c.open ?? 0 },
    { v: "in_progress", t: "In progress", n: c.in_progress ?? 0 },
    { v: "resolved", t: "Resolved", n: c.resolved ?? 0 },
    { v: "closed", t: "Closed", n: c.closed ?? 0 },
  ];

  return (
    <AdminPage>
      <AdminPageHeader title="Tickets and disputes" description="Disputes, delivery problems, store reports and questions from households. Urgent and open tickets come first." />

      <AdminPills label="Filter by status" items={tabs.map((f) => ({ href: listHref("/admin/tickets", { ...filters, status: f.v }), text: f.t, active: status === f.v, count: f.n }))} />

      <AdminFilterBar action="/admin/tickets" hidden={{ status }} clearHref={listHref("/admin/tickets", { status })} filtered={filtered}>
        <FilterSearch defaultValue={q} placeholder="Ticket number, subject, household, phone, store" label="Search tickets" />
        <FilterSelect
          name="priority"
          label="Priority"
          defaultValue={priority}
          options={[{ value: "", label: "Any priority" }, { value: "urgent", label: "Urgent" }, { value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }]}
        />
        <FilterSelect
          name="category"
          label="Type"
          defaultValue={category}
          options={[{ value: "", label: "Any type" }, ...Object.entries(TICKET_CATEGORIES).map(([value, meta]) => ({ value, label: meta.label }))]}
        />
        <FilterSelect
          name="owner"
          label="Owner"
          defaultValue={owner}
          options={[{ value: "", label: "Anyone" }, { value: "none", label: "No owner" }, ...assignees.map((a) => ({ value: a.id, label: a.isMe ? `${a.label} (you)` : a.label }))]}
        />
      </AdminFilterBar>

      <p className="text-sm text-muted" aria-live="polite">
        <span className="font-semibold tabular-nums text-ink">{data.total}</span> {data.total === 1 ? "ticket" : "tickets"}
      </p>
      <ExportCsvLink href={exportCsvHref("/admin/export/tickets", filters)} count={data.total} />

      {data.tickets.length === 0 ? (
        <AdminEmpty
          title={filtered || status ? "No tickets match these filters" : "No tickets yet"}
          hint={filtered || status ? "Try another status or clear the filters." : "Tickets show here when a household asks for help in the app."}
        />
      ) : (
        <ul className="space-y-3">
          {data.tickets.map((t) => (
            <AdminTicketCard
              key={t.id}
              assignees={assignees}
              defaultOpen={data.tickets.length === 1 && Boolean(q)}
              ticket={{
                id: t.id,
                number: t.number,
                userId: t.userId,
                userName: t.userName,
                userPhone: t.userPhone,
                userEmail: t.userEmail,
                vendorId: t.vendorId,
                vendorName: t.vendorName,
                category: t.category,
                subject: t.subject,
                description: t.description,
                orderId: t.orderId,
                orderNumber: t.orderNumber,
                bookingId: t.bookingId,
                bookingNumber: t.bookingNumber,
                status: t.status,
                priority: t.priority,
                adminNotes: t.adminNotes,
                resolution: t.resolution,
                assigneeId: t.assigneeId,
                assignee: t.assignee,
                createdAt: t.createdAt.toISOString(),
                resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : null,
              }}
            />
          ))}
        </ul>
      )}

      <AdminPagination page={data.page} totalPages={data.totalPages} totalItems={data.total} limit={data.limit} />
    </AdminPage>
  );
}
