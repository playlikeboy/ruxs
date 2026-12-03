import { requireVendorModule } from "@/lib/auth/session";
import { formatINR } from "@/core/money";
import { getVendorAnalytics } from "@/features/analytics/queries";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Analytics" };

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const fmtDay = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));

export default async function AnalyticsPage({
  params,
}: {
  params: Promise<{ vendor: string }>;
}) {
  const { vendor: slug } = await params;
  await requireVendorModule(slug, "analytics", ["owner", "staff"]);
  const data = await getVendorAnalytics(slug);

  const count = (status: string) =>
    Number(data.byStatus.find((row) => row.status === status)?.orderCount ?? 0);
  const units = (status: string) =>
    Number(data.byStatus.find((row) => row.status === status)?.units ?? 0);
  const deliveredValue = data.byStatus.reduce(
    (sum, row) => sum + Number(row.deliveredValuePaise),
    0
  );
  const totalOrders = data.byStatus.reduce(
    (sum, row) => sum + Number(row.orderCount),
    0
  );

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Analytics"
        description={`Plan deliveries from ${fmtDay(data.fromDate)} to ${fmtDay(data.toDate)}. Value uses the price each delivered order was placed at, not payments received.`}
      />

      <section aria-label="Last 30 days" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-card border border-line bg-surface p-4">
          <p className="text-xs text-muted">Orders created</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">{totalOrders.toLocaleString("en-IN")}</p>
          <p className="mt-1 text-xs text-muted">All statuses, 30 days</p>
        </div>
        <div className="rounded-card border border-line bg-surface p-4">
          <p className="text-xs text-muted">Delivered orders</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-good">{count("delivered").toLocaleString("en-IN")}</p>
          <p className="mt-1 text-xs text-muted">{units("delivered").toLocaleString("en-IN")} units delivered</p>
        </div>
        <div className="rounded-card border border-line bg-surface p-4">
          <p className="text-xs text-muted">Still confirmed</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">{count("confirmed").toLocaleString("en-IN")}</p>
          <p className="mt-1 text-xs text-muted">Orders not yet closed</p>
        </div>
        <div className="rounded-card border border-line bg-surface p-4">
          <p className="text-xs text-muted">Delivered value</p>
          <p className="mt-2 break-words text-2xl font-semibold tabular-nums text-ink">{formatINR(deliveredValue)}</p>
          <p className="mt-1 text-xs text-muted">Based on order-time prices</p>
        </div>
      </section>

      <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
        <h2 className="text-base font-semibold text-ink">Status breakdown</h2>
        {data.byStatus.length === 0 ? (
          <p className="mt-3 text-sm text-muted">There are no orders in this 30-day window yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-line">
            {data.byStatus.map((row) => (
              <div key={row.status} className="flex items-center justify-between gap-4 py-3">
                <span className="text-sm capitalize text-ink">{row.status.replaceAll("_", " ")}</span>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums text-ink">{Number(row.orderCount).toLocaleString("en-IN")} orders</p>
                  <p className="text-xs text-muted">{Number(row.units).toLocaleString("en-IN")} units</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Product performance</h2>
          <p className="mt-1 text-sm text-muted">Past orders keep their recorded unit price when you later change a product&apos;s price.</p>
        </div>
        {data.byProduct.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Product statistics will appear after orders are created.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th scope="col" className="py-3 pr-4 font-medium">Product</th>
                  <th scope="col" className="py-3 pr-4 font-medium">Shift</th>
                  <th scope="col" className="py-3 pr-4 text-right font-medium">Orders</th>
                  <th scope="col" className="py-3 pr-4 text-right font-medium">Units delivered</th>
                  <th scope="col" className="py-3 text-right font-medium">Delivered value</th>
                </tr>
              </thead>
              <tbody>
                {data.byProduct.map((product) => (
                  <tr key={product.productId} className="border-b border-line last:border-0">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-ink">{product.productName}</p>
                      <p className="text-xs capitalize text-muted">{product.kind}</p>
                    </td>
                    <td className="py-3 pr-4 capitalize text-muted">{product.shift}</td>
                    <td className="py-3 pr-4 text-right tabular-nums text-ink">{Number(product.orderCount).toLocaleString("en-IN")}</td>
                    <td className="py-3 pr-4 text-right tabular-nums text-ink">{Number(product.deliveredUnits).toLocaleString("en-IN")}</td>
                    <td className="py-3 text-right tabular-nums text-ink">{formatINR(Number(product.deliveredValuePaise))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
