import { requireVendorModule } from "@/lib/auth/session";
import { ExportCsvLink } from "@/components/ui/export-csv-link";
import { addDaysIST, todayIST } from "@/core/time";
import { getVendorBills } from "@/features/billing/queries";
import { GenerateBillsButton } from "@/features/billing/components/generate-bills-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/card";
import { InvoiceCard } from "./_components/invoice-card";

export const metadata = { title: "Bills" };

export default async function BillsPage({
  params,
}: {
  params: Promise<{ vendor: string }>;
}) {
  const { vendor: slug } = await params;
  const access = await requireVendorModule(slug, "bills", ["owner", "staff"]);
  const today = todayIST();
  const currentPeriod = today.substring(0, 7);
  // Suggest last month: this month's bill would be partial and blocks the full one.
  const lastPeriod = addDaysIST(`${currentPeriod}-01`, -1).substring(0, 7);

  const bills = await getVendorBills(slug);

  return (
    <div className="max-w-3xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Bills & khata"
        description="Monthly itemised bills, worked out from each household's khata."
        action={access.role === "owner" ? <GenerateBillsButton slug={slug} defaultPeriod={lastPeriod} currentPeriod={currentPeriod} /> : undefined}
      />

      {/* Money files are for the owner only; the export route refuses everyone else. */}
      {access.role === "owner" && (
        <div className="flex flex-wrap items-center gap-2">
          <ExportCsvLink href={`/merchant-panel/${slug}/export/bills`} label="Export bills" count={bills.length} />
          <ExportCsvLink href={`/merchant-panel/${slug}/export/ledger`} label="Export khata" />
        </div>
      )}

      {bills.length === 0 ? (
        <EmptyState
          title="No bills generated yet"
          description="Bills are made automatically on the 1st at 10:00 IST. Owners can use Generate bills above to make them now."
          icon="bill"
        />
      ) : (
        <ul className="space-y-3">
          {bills.map((bill) => (
            <InvoiceCard key={bill.invoice.id} slug={slug} bill={bill} showPeriod />
          ))}
        </ul>
      )}
    </div>
  );
}
