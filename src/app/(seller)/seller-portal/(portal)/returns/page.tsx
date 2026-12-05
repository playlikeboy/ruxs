import Link from "next/link";
import { Search } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { ExportCsvLink, exportCsvHref } from "@/components/ui/export-csv-link";
import { formatINR } from "@/core/money";
import { STORE_RETURN_STATUS_LABELS } from "@/core/store";
import { waitLabel } from "@/core/store-ops";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { requireSeller } from "@/features/store/seller-auth";
import { parsePage, parseSearch } from "@/features/store/schemas";
import { getSellerReturns, parseSellerReturnFilter, type SellerReturnFilter, type SellerReturnRow } from "@/features/store/seller-orders";
import { FilterPills, hrefWith } from "@/features/store/seller-components/filter-pills";
import { ReturnActions } from "@/features/store/seller-components/return-actions";
import { EmptyNote, PAGE, PageHeader, searchInput } from "@/features/store/seller-components/seller-ui";
import { ReturnBadge, StorePaymentBadge, istDateTime } from "@/features/store/seller-components/store-labels";

export const metadata = { title: "Returns" };

const ORDER: SellerReturnFilter[] = ["open", "requested", "approved", "received", "refunded", "rejected", "all"];
const PILL: Record<SellerReturnFilter, string> = {
  open: "Needs action",
  requested: "To decide",
  approved: "Waiting for parcel",
  received: "To refund",
  refunded: STORE_RETURN_STATUS_LABELS.refunded,
  rejected: "Declined",
  all: "All",
};

/** What the team has to do next for this return, in plain words. */
function nextStep(r: SellerReturnRow): string | null {
  if (r.status === "requested") return "Read the reason, then approve or decline.";
  if (r.status === "approved") return "Waiting for the parcel to come back. Mark it received when it arrives.";
  if (r.status === "received") {
    if (r.paymentStatus === "refund_due" || r.paymentStatus === "paid") return r.paymentMode === "online" ? "Parcel is back. Send the refund through Razorpay." : "Parcel is back. Give the cash back, then record the refund.";
    return "Parcel is back and the money is already settled. Close the return.";
  }
  return null;
}

export default async function SellerReturnsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeller();
  const sp = await searchParams;
  const status = parseSellerReturnFilter(sp.status);
  const q = parseSearch(sp.q);
  const list = await getSellerReturns({ status, q, page: parsePage(sp.page) });
  const base = "/seller-portal/returns";

  return (
    <div className={PAGE}>
      <PageHeader
        title="Returns"
        description="A return covers the whole order. Approve it, mark the parcel received, then refund. Declining needs a reason the household can read."
        actions={<ExportCsvLink size="sm" href={exportCsvHref("/seller-portal/export/returns", { status, q })} count={list.total} />}
      />

      <form role="search" action={base} className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input name="q" type="search" defaultValue={q} placeholder="Order number, name or phone" aria-label="Search returns" className={searchInput} />
        </div>
        {status !== "open" && <input type="hidden" name="status" value={status} />}
        <button type="submit" className={buttonClass("secondary", "md")}>
          Search
        </button>
        {q && (
          <Link href={hrefWith(base, { status: status === "open" ? undefined : status })} className={buttonClass("ghost", "md")}>
            Clear
          </Link>
        )}
      </form>

      <FilterPills
        label="Filter returns"
        current={status}
        items={ORDER.map((s) => ({
          value: s,
          text: PILL[s],
          count: list.counts[s],
          href: hrefWith(base, { q: q || undefined, status: s === "open" ? undefined : s }),
        }))}
      />

      {list.rows.length === 0 ? (
        <EmptyNote
          title={q ? "No return matches" : status === "open" ? "No returns waiting" : "No returns here"}
          body={
            q
              ? "Check the order number or try the phone number."
              : status === "open"
                ? "When a household asks to return a delivered order, it shows up here until it is refunded or declined."
                : "Try another filter."
          }
        />
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {list.rows.map((r) => {
            const step = nextStep(r);
            const steps = [
              r.deliveredAt && `Delivered ${istDateTime(r.deliveredAt)}`,
              `Asked ${istDateTime(r.createdAt)}`,
              r.approvedAt && `Approved ${istDateTime(r.approvedAt)}`,
              r.rejectedAt && `Declined ${istDateTime(r.rejectedAt)}`,
              r.receivedAt && `Received ${istDateTime(r.receivedAt)}`,
              r.refundedAt && `Closed ${istDateTime(r.refundedAt)}`,
            ].filter(Boolean);
            return (
              <li key={r.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/seller-portal/orders/${r.orderId}`} className="inline-flex min-h-9 items-center text-sm font-semibold tabular-nums text-ink hover:text-accent hover:underline">
                    {r.orderNumber}
                  </Link>
                  <ReturnBadge status={r.status} />
                  <StorePaymentBadge status={r.paymentStatus} mode={r.paymentMode} />
                  <span className="ml-auto text-sm font-semibold tabular-nums text-ink">{formatINR(r.totalPaise)}</span>
                </div>
                <p className="text-xs text-muted">
                  {r.customerName} ·{" "}
                  <a href={`tel:${r.phone}`} className="tabular-nums text-accent hover:underline">
                    {r.phone}
                  </a>
                </p>
                {r.items.length > 0 && (
                  <p className="max-w-[70ch] break-words text-xs text-muted">
                    {r.items.map((it) => `${it.qty} × ${it.name}`).join(", ")}
                  </p>
                )}
                <p className="max-w-[70ch] break-words text-sm text-ink">
                  <span className="font-semibold">Reason:</span> {r.reason}
                </p>
                {r.adminNote && (
                  <p className="max-w-[70ch] break-words text-sm text-muted">
                    <span className="font-semibold text-ink">Our note:</span> {r.adminNote}
                  </p>
                )}
                <p className="text-xs tabular-nums text-muted">{steps.join(" · ")}</p>
                {step && (
                  <p className="text-sm text-ink">
                    {step} <span className="text-xs tabular-nums text-muted">At this step for {waitLabel(r.stepHours)}.</span>
                  </p>
                )}
                <ReturnActions ret={r} />
              </li>
            );
          })}
        </ul>
      )}

      <AdminPagination page={list.page} totalPages={list.totalPages} totalItems={list.total} limit={list.pageSize} />
    </div>
  );
}
