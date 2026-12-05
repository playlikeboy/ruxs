import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@/core/money";
import { codRiskReason } from "@/core/store-ops";
import { AdminPagination } from "@/features/admin/components/admin-pagination";
import { requireSeller } from "@/features/store/seller-auth";
import { parsePage } from "@/features/store/schemas";
import { getSellerCustomer, getSellerOrders } from "@/features/store/seller-orders";
import { PAGE, PageHeader, Panel, rowLink } from "@/features/store/seller-components/seller-ui";
import { CodRiskBadge, StorePaymentBadge, StoreStatusBadge, istDate, istDateTime } from "@/features/store/seller-components/store-labels";

export const metadata = { title: "Customer" };

/** One household's store history: lifetime totals, its cash-on-delivery record and every order. */
export default async function SellerCustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeller();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const userId = decodeURIComponent(id);
  const c = await getSellerCustomer(userId);
  if (!c) notFound();
  const list = await getSellerOrders({ status: "all", userId, page: parsePage(sp.page) });
  const place = [c.city, c.state].filter(Boolean).join(", ");
  const codTotal = c.cod.delivered + c.cod.refused + c.cod.cancelled;

  const stats = [
    { k: "Booked orders", v: String(c.orders), sub: c.allOrders > c.orders ? `${c.allOrders} placed in all` : null },
    { k: "Lifetime value", v: formatINR(c.spentPaise), sub: c.orders > 0 ? `${formatINR(Math.round(c.spentPaise / c.orders))} average order` : null },
    { k: "Cancelled / returned", v: `${c.cancelled} / ${c.returned}`, sub: null },
    { k: "First order", v: istDate(c.firstOrderAt), sub: `Latest ${istDate(c.lastOrderAt)}` },
  ];

  return (
    <div className={PAGE}>
      <PageHeader
        back={{ href: "/seller-portal/customers", label: "Customers" }}
        title={c.name || "No name"}
        meta={
          <>
            <a href={`tel:${c.phone}`} className="inline-flex min-h-9 items-center text-sm tabular-nums text-accent hover:underline">
              {c.phone}
            </a>
            {c.email && <span className="break-all text-sm text-muted">{c.email}</span>}
            {place && <span className="text-sm text-muted">{place}</span>}
          </>
        }
        description="Name, phone and city are from this household's latest order."
      />

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.k} className="bg-surface px-4 py-3">
            <dt className="text-xs font-medium text-muted">{s.k}</dt>
            <dd className="text-lg font-semibold tabular-nums text-ink">{s.v}</dd>
            {s.sub && <dd className="text-xs tabular-nums text-muted">{s.sub}</dd>}
          </div>
        ))}
      </dl>

      <Panel id="cod-h" title="Cash on delivery record" note="Counted from this household's own orders. Nothing is guessed." padded>
        {codTotal === 0 ? (
          <p className="text-sm text-muted">No cash-on-delivery orders yet.</p>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-2 text-ink">
              {c.codRisk === "none" ? <span className="font-semibold text-good">No COD problems so far.</span> : <CodRiskBadge risk={c.codRisk} />}
              <span>{codRiskReason(c.cod)}.</span>
            </p>
            {c.codRisk === "high" && <p className="text-ink">Consider calling to confirm before sending this household another cash-on-delivery parcel.</p>}
          </div>
        )}
        {(c.codOpenPaise > 0 || c.refundDuePaise > 0) && (
          <dl className="mt-3 grid gap-x-6 gap-y-1 border-t border-line pt-3 text-sm sm:grid-cols-2">
            {c.codOpenPaise > 0 && (
              <div>
                <dt className="text-xs text-muted">Cash still to collect on open orders</dt>
                <dd className="font-semibold tabular-nums text-ink">{formatINR(c.codOpenPaise)}</dd>
              </div>
            )}
            {c.refundDuePaise > 0 && (
              <div>
                <dt className="text-xs text-muted">Refunds we owe this household</dt>
                <dd className="font-semibold tabular-nums text-bad">{formatINR(c.refundDuePaise)}</dd>
              </div>
            )}
          </dl>
        )}
      </Panel>

      <Panel id="orders-h" title={<>Orders <span className="tabular-nums text-muted">({list.total})</span></>} note="Newest first.">
        <ul className="divide-y divide-line">
          {list.rows.map((r) => (
            <li key={r.id}>
              <Link href={`/seller-portal/orders/${r.id}`} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 ${rowLink}`}>
                <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <span className="block text-sm font-semibold tabular-nums text-ink">{r.orderNumber}</span>
                  <span className="block truncate text-xs text-muted">
                    {istDateTime(r.createdAt)} · {r.itemCount} {r.itemCount === 1 ? "item" : "items"}
                  </span>
                </span>
                <StoreStatusBadge status={r.status} />
                <StorePaymentBadge status={r.paymentStatus} mode={r.paymentMode} />
                <span className="ml-auto w-20 text-right text-sm font-semibold tabular-nums text-ink">{formatINR(r.totalPaise)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>

      <AdminPagination page={list.page} totalPages={list.totalPages} totalItems={list.total} limit={list.pageSize} />
    </div>
  );
}
