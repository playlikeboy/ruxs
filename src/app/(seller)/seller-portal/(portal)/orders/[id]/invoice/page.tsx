import { notFound } from "next/navigation";
import { requireSeller } from "@/features/store/seller-auth";
import { getSellerOrderSheets } from "@/features/store/seller-orders";
import { InvoiceSheet, SheetPrintStyle, invoiceWarning } from "@/features/store/seller-components/order-sheets";
import { PrintButton } from "@/features/store/seller-components/print-button";
import { PAGE, PageHeader } from "@/features/store/seller-components/seller-ui";

export const metadata = { title: "Invoice" };

/** A printable bill for the household. The portal chrome hides itself in print, so the sheet is all that prints. */
export default async function SellerInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireSeller();
  const { id } = await params;
  const [o] = await getSellerOrderSheets([id]);
  if (!o) notFound();
  const warning = invoiceWarning(o);

  return (
    <div className={PAGE}>
      <SheetPrintStyle />
      <div className="print:hidden">
        <PageHeader
          back={{ href: `/seller-portal/orders/${o.id}`, label: `Order ${o.orderNumber}` }}
          title="Invoice"
          description="Print it or save it as a PDF from the print dialog. Prices include GST; this sheet does not split the tax per item."
          actions={<PrintButton label="Print invoice" />}
        />
        {warning && (
          <p role="status" className="mt-4 rounded-[12px] bg-butter px-4 py-3 text-sm text-warn">
            {warning} The same line prints on the sheet.
          </p>
        )}
      </div>
      <InvoiceSheet o={o} />
    </div>
  );
}
