import { ButtonLink } from "@/components/ui/button";
import { requireSeller } from "@/features/store/seller-auth";
import { getSellerOrderSheets, SELLER_PRINT_MAX } from "@/features/store/seller-orders";
import { InvoiceSheet, PackingSlipSheet, SheetPrintStyle, SheetStack, invoiceWarning } from "@/features/store/seller-components/order-sheets";
import { PrintButton } from "@/features/store/seller-components/print-button";
import { EmptyNote, PAGE, PageHeader } from "@/features/store/seller-components/seller-ui";

export const metadata = { title: "Print orders" };

/** Packing slips or invoices for the orders ticked on the orders list, one per page. */
export default async function SellerOrdersPrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSeller();
  const sp = await searchParams;
  const raw = Array.isArray(sp.ids) ? sp.ids.join(",") : (sp.ids ?? "");
  const asked = [...new Set(raw.split(",").map((s) => s.trim()).filter((s) => s.length > 0 && s.length <= 80))];
  const doc = sp.doc === "invoice" ? "invoice" : "slip";
  const orders = await getSellerOrderSheets(asked);
  const noun = doc === "invoice" ? (orders.length === 1 ? "invoice" : "invoices") : orders.length === 1 ? "packing slip" : "packing slips";
  const missing = Math.min(asked.length, SELLER_PRINT_MAX) - orders.length;
  const flagged = orders.filter((o) => (doc === "invoice" ? invoiceWarning(o) !== null : o.status === "cancelled" || o.status === "awaiting_payment"));

  return (
    <div className={PAGE}>
      <SheetPrintStyle />
      <div className="space-y-3 print:hidden">
        <PageHeader
          back={{ href: "/seller-portal/orders", label: "Orders" }}
          title={orders.length > 0 ? <><span className="tabular-nums">{orders.length}</span> {noun}</> : "Print orders"}
          description="Check the sheets below, then print. Each order starts on a new page. Neither sheet names a partner or a courier."
          actions={orders.length > 0 ? <PrintButton label={`Print ${orders.length} ${noun}`} /> : undefined}
        />
        {asked.length > SELLER_PRINT_MAX && (
          <p role="status" className="rounded-[12px] bg-butter px-4 py-3 text-sm text-warn">
            Only the first {SELLER_PRINT_MAX} orders are shown. Print the rest in a second run.
          </p>
        )}
        {missing > 0 && orders.length > 0 && (
          <p role="status" className="rounded-[12px] bg-butter px-4 py-3 text-sm text-warn">
            {missing} {missing === 1 ? "order was" : "orders were"} not found and left out.
          </p>
        )}
        {flagged.length > 0 && (
          <p role="status" className="rounded-[12px] bg-butter px-4 py-3 text-sm text-warn">
            {flagged.length === 1 ? "One sheet is" : `${flagged.length} sheets are`} for a cancelled, unpaid or returned order ({flagged.map((o) => o.orderNumber).join(", ")}). Each says so in a box at the top.
          </p>
        )}
      </div>

      {orders.length === 0 ? (
        <EmptyNote
          title="Nothing to print"
          body="Tick orders on the orders list, then choose Print packing slips or Print invoices."
          action={<ButtonLink href="/seller-portal/orders" variant="secondary" size="sm">Back to orders</ButtonLink>}
        />
      ) : (
        <SheetStack>{orders.map((o) => (doc === "invoice" ? <InvoiceSheet key={o.id} o={o} /> : <PackingSlipSheet key={o.id} o={o} />))}</SheetStack>
      )}
    </div>
  );
}
