import { requireVendorModule } from "@/lib/auth/session";
import Link from "next/link";
import { getVendorAssetOverview } from "@/features/assets/queries";
import { PageHeader } from "@/components/ui/card";

export const metadata = { title: "Inventory" };

export default async function InventoryPage({
  params,
}: {
  params: Promise<{ vendor: string }>;
}) {
  const { vendor: slug } = await params;
  const access = await requireVendorModule(slug, "inventory");
  const { assets, householdBalances } = await getVendorAssetOverview(slug);

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Inventory & returnables"
        description="Cans, dabbas and other returnables, tracked from what goes out on deliveries and what comes back. A positive number is still with households."
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {assets.length === 0 ? (
          <div className="rounded-card border border-line bg-surface p-5 sm:col-span-2 xl:col-span-3">
            <h2 className="font-semibold text-ink">No returnables tracked yet</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              {access.role === "owner" ? "Add a returnable (can, dabba, bottle) to an item in your catalogue." : "The owner adds a returnable (can, dabba, bottle) to an item in the catalogue."} Delivery runs then record what goes out and comes back.
            </p>
            {access.role === "owner" && (
              <Link href={"/merchant-panel/" + slug + "/products"} className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-accent hover:underline">Open catalogue →</Link>
            )}
          </div>
        ) : assets.map((asset) => (
          <article key={asset.asset} className="rounded-card border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold capitalize text-muted">{asset.asset}</h2>
            <p className="mt-2 text-4xl font-semibold tabular-nums text-ink">{asset.outstanding.toLocaleString("en-IN")}</p>
            <p className="mt-1 text-sm text-muted">{asset.outstanding < 0 ? "Net extra returns recorded" : "Net units with households"}</p>
            <div className="mt-4 border-t border-line pt-3 text-sm text-ink">
              <span className="font-semibold tabular-nums">{asset.households.toLocaleString("en-IN")}</span> households with a non-zero balance
            </div>
          </article>
        ))}
      </section>

      <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Household asset balances</h2>
          <p className="mt-1 text-sm text-muted">Totals of every delivery and return. Households at zero are hidden.</p>
        </div>
        {householdBalances.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Every household is at zero. Balances appear here after tracked deliveries or returns.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th scope="col" className="py-3 pr-4 font-medium">Household</th>
                  <th scope="col" className="py-3 pr-4 font-medium">Asset</th>
                  <th scope="col" className="py-3 text-right font-medium">Net out</th>
                </tr>
              </thead>
              <tbody>
                {householdBalances.map((row) => (
                  <tr key={row.asset + "-" + row.customerId} className="border-b border-line last:border-0">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-ink">{row.customerName}</p>
                      <p className="text-xs text-muted">{row.society}{row.tower && row.tower !== "-" ? ", " + row.tower : ""}{row.floor && row.floor !== "-" ? " · Floor " + row.floor : ""}{row.flat ? " · Flat " + row.flat : ""}</p>
                    </td>
                    <td className="py-3 pr-4 text-muted">{row.asset}</td>
                    <td className="py-3 text-right font-semibold tabular-nums text-ink">{Number(row.balance).toLocaleString("en-IN")}</td>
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
