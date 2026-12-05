import Link from "next/link";
import { Search, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { getApplications, type ApplicationStatus } from "@/features/applications/queries";
import { ApplicationRow } from "@/features/applications/components/application-row";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { ExportCsvLink, exportCsvHref } from "@/components/ui/export-csv-link";

export const metadata = { title: "Applications" };

const TABS: { v: ApplicationStatus | ""; label: string }[] = [
  { v: "new", label: "New" },
  { v: "contacted", label: "Called" },
  { v: "approved", label: "Approved" },
  { v: "rejected", label: "Rejected" },
  { v: "", label: "All" },
];

function applicationsHref(f: { status: string; q?: string; category?: string }) {
  const params = new URLSearchParams({ status: f.status || "all" });
  if (f.category) params.set("category", f.category);
  if (f.q) params.set("q", f.q);
  return `/admin/applications?${params.toString()}`;
}

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; category?: string; page?: string }> }) {
  const { status: raw, q: rawQ = "", category: rawCategory = "", page: rawPage } = await searchParams;
  const q = rawQ.trim().slice(0, 100);
  const category = /^[a-z0-9_-]{1,40}$/.test(rawCategory) ? rawCategory : "";
  // A search looks everywhere unless a status tab was chosen: the application may already be approved or rejected.
  const status: ApplicationStatus | "" = raw === "all" ? "" : (TABS.find((t) => t.v !== "" && t.v === raw)?.v ?? (q ? "" : "new"));
  const { rows, counts, categories, total, totalPages, page, limit } = await getApplications({
    status: status || undefined,
    categoryId: category || undefined,
    q: q || undefined,
    page: Math.max(1, parseInt(rawPage ?? "1", 10) || 1),
    limit: 20,
  });
  const all = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const filtered = Boolean(q || category);

  return (
    <div className="max-w-3xl space-y-4 p-4 sm:space-y-5 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Merchant applications</h1>
        <p className="mt-1 text-sm text-muted">From the public form at /apply. Call to verify, note what you learned, then approve to create the store and its login.</p>
      </div>
      <ExportCsvLink href={exportCsvHref("/admin/export/applications", { status: status || "all", q, category })} count={total} />

      <form role="search" aria-label="Find applications" className="flex flex-wrap gap-2">
        <input type="hidden" name="status" value={status || "all"} />
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Business, owner, phone, area…"
            aria-label="Search applications"
            className="h-11 w-full rounded-control border border-line bg-surface pl-9 pr-3 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </div>
        <label className="sr-only" htmlFor="application-category">
          Category
        </label>
        <select id="application-category" name="category" defaultValue={category} className="h-11 min-w-0 flex-1 basis-40 rounded-control border border-line bg-surface px-3 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 sm:flex-none">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} ({c.count})
            </option>
          ))}
        </select>
        <button type="submit" className="inline-flex h-11 items-center rounded-control bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          Apply
        </button>
      </form>

      <nav aria-label="Application status" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = status === t.v;
          const n = t.v ? (counts[t.v] ?? 0) : all;
          return (
            <Link
              key={t.label}
              href={applicationsHref({ status: t.v, q, category })}
              aria-current={active ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", active ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink/40")}
            >
              {t.label} <span className="tabular-nums opacity-70">{n}</span>
            </Link>
          );
        })}
      </nav>

      {filtered && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted" aria-live="polite">
          <span>
            <span className="font-semibold tabular-nums text-ink">{total}</span> {total === 1 ? "application matches" : "applications match"}
            {q ? <> &ldquo;{q}&rdquo;</> : null}
          </span>
          <Link href={applicationsHref({ status })} className="inline-flex min-h-11 items-center gap-1 font-semibold text-accent hover:underline">
            <X className="h-4 w-4" aria-hidden="true" /> Clear
          </Link>
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">
          {filtered ? (
            <p>No application matches. Try a different spelling, the phone number, or another status tab.</p>
          ) : status === "new" ? (
            <p>No new applications. When a business applies at /apply it shows up here and admins get an email.</p>
          ) : (
            <p>Nothing in this tab yet.</p>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ app, categoryLabel, otherApplications, existingVendors }) => (
            <ApplicationRow
              key={app.id}
              a={{
                id: app.id,
                businessName: app.businessName,
                ownerName: app.ownerName,
                phone: app.phone,
                email: app.email,
                categoryLabel,
                area: app.area,
                city: app.city,
                details: app.details,
                status: app.status,
                adminNotes: app.adminNotes,
                vendorId: app.vendorId,
                createdAt: app.createdAt.toISOString(),
                otherApplications,
                existingVendors,
              }}
            />
          ))}
        </ul>
      )}

      <AdminPagination page={page} totalPages={totalPages} totalItems={total} limit={limit} />
    </div>
  );
}
