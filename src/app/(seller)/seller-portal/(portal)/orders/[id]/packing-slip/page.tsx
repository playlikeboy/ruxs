import { notFound } from "next/navigation";
import { requireSeller } from "@/features/store/seller-auth";
import { getSellerOrderSheets } from "@/features/store/seller-orders";
import { PackingSlipSheet, SheetPrintStyle } from "@/features/store/seller-components/order-sheets";
import { PrintButton } from "@/features/store/seller-components/print-button";
import { PAGE, PageHeader } from "@/features/store/seller-components/seller-ui";

export const metadata = { title: "Packing slip" };

/** Goes in the box. The portal chrome hides itself in print, so the sheet is all that prints. */
export default async function SellerPackingSlipPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSeller();
  const { id } = await params;
  const [o] = await getSellerOrderSheets([id]);
  if (!o) notFound();

  return (
    <div className={PAGE}>
      <SheetPrintStyle />
      <div className="print:hidden">
        <PageHeader
          back={{ href: `/seller-portal/orders/${o.id}`, label: `Order ${o.orderNumber}` }}
          title="Packing slip"
          description="Print it and put it in the box. It lists what to pack and the cash to collect, with no prices, partner or courier name."
          actions={<PrintButton label="Print slip" />}
        />
      </div>
      <PackingSlipSheet o={o} />
    </div>
  );
}
