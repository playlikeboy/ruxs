import { requireVendorModule } from "@/lib/auth/session";
import { ExportCsvLink, exportCsvHref } from "@/components/ui/export-csv-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { todayIST } from "@/core/time";
import { getVendorBills } from "@/features/billing/queries";
import { GenerateBillsButton } from "@/features/billing/components/generate-bills-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/card";
import { InvoiceCard } from "../_components/invoice-card";

export const metadata = { title: "Bills for the month" };

// Bill periods are calendar months, e.g. 2026-10.
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function VendorMonthlyBillsPage({
  params,
}: {
  params: Promise<{ vendor: string; month: string }>;
}) {
  const { vendor: slug, month } = await params;
  const access = await requireVendorModule(slug, "bills", ["owner", "staff"]);
  if (!PERIOD.test(month)) notFound();
  const bills = await getVendorBills(slug, month);
  const label = monthFmt.format(new Date(`${month}-01T00:00:00Z`));

  return (
    <div className="max-w-3xl space-y-4 p-4 sm:p-6">
      <Link href={`/merchant-panel/${slug}/bills`} className="text-sm font-semibold text-muted hover:text-ink">
        ← All bills
      </Link>

      <PageHeader
        title={`Bills for ${label}`}
        description="Itemised statements, worked out from each household's khata."
        action={access.role === "owner" ? <GenerateBillsButton slug={slug} defaultPeriod={month} currentPeriod={todayIST().substring(0, 7)} /> : undefined}
      />

      {access.role === "owner" && bills.length > 0 && (
        <ExportCsvLink href={exportCsvHref(`/merchant-panel/${slug}/export/bills`, { period: month })} label="Export bills" count={bills.length} />
      )}

      {bills.length === 0 ? (
        <EmptyState
          title={`No bills for ${label} yet`}
          description="Owners can use Generate bills above to make one for every active customer khata."
          icon="bill"
        />
      ) : (
        <ul className="space-y-3">
          {bills.map((bill) => (
            <InvoiceCard key={bill.invoice.id} slug={slug} bill={bill} />
          ))}
        </ul>
      )}
    </div>
  );
}
