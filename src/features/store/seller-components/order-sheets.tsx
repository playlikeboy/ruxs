import { formatINR } from "@/core/money";
import { STORE_PAYMENT_STATUS_LABELS } from "@/core/store";
import type { SellerOrderSheet } from "../seller-orders";
import { istDate } from "./store-labels";

/**
 * The two sheets that leave the building with a parcel. Both can reach a
 * household, so neither names a fulfilment partner or a courier: parcels are
 * "shipped by RUXs". Black on white, sized for A4, one order per page.
 */

const SHEET =
  "mx-auto max-w-2xl break-inside-avoid-page rounded-card border border-line bg-white p-6 text-black print:max-w-none print:rounded-none print:border-0 print:p-0";

/** Page size and margins for the print run. Rendered once per page of sheets. */
export function SheetPrintStyle() {
  return <style>{"@page { size: A4; margin: 14mm; } @media print { html, body { background: #fff !important; } }"}</style>;
}

/** Stacks sheets with a page break after each one except the last. */
export function SheetStack({ children }: { children: React.ReactNode[] }) {
  return (
    <div className="space-y-6 print:space-y-0">
      {children.map((child, i) => (
        <div key={i} className={i < children.length - 1 ? "print:break-after-page" : undefined}>
          {child}
        </div>
      ))}
    </div>
  );
}

function ShipTo({ o, landmark }: { o: SellerOrderSheet; landmark: boolean }) {
  return (
    <>
      <p className="mt-1 font-semibold">{o.customerName}</p>
      <p className="tabular-nums">{o.phone}</p>
      {o.shipTo ? (
        <address className="mt-1 break-words not-italic">
          {o.shipTo.line1}
          {o.shipTo.line2 && (
            <>
              <br />
              {o.shipTo.line2}
            </>
          )}
          {landmark && o.shipTo.landmark && (
            <>
              <br />
              Near {o.shipTo.landmark}
            </>
          )}
          <br />
          {o.shipTo.city}, {o.shipTo.state} <span className="font-semibold tabular-nums">{o.shipTo.pincode}</span>
        </address>
      ) : (
        <p className="mt-1 whitespace-pre-line break-words">{o.address}</p>
      )}
    </>
  );
}

/** Why this order's invoice is not a bill yet (or any more); null for a normal order. */
export function invoiceWarning(o: Pick<SellerOrderSheet, "status">): string | null {
  if (o.status === "cancelled") return "Cancelled order. Not a valid bill.";
  if (o.status === "awaiting_payment") return "Payment not received yet. Not a final bill.";
  if (o.status === "returned") return "This order was returned.";
  return null;
}

/**
 * The household's bill. Prices already include GST; orders do not record each
 * item's GST rate at the time of sale, so no tax split is printed.
 */
export function InvoiceSheet({ o }: { o: SellerOrderSheet }) {
  const warning = invoiceWarning(o);
  const units = o.items.reduce((n, it) => n + it.qty, 0);
  const due = o.codToCollectPaise;
  return (
    <article className={SHEET}>
      <header className="flex items-start justify-between gap-4 border-b border-black pb-3">
        <div>
          <p className="text-lg font-bold">RUXs Store</p>
          <p className="text-sm">Invoice</p>
        </div>
        <dl className="text-right text-sm">
          <div>
            <dt className="inline">Invoice no. </dt>
            <dd className="inline font-semibold tabular-nums">{o.orderNumber}</dd>
          </div>
          <div>
            <dt className="inline">Order date: </dt>
            <dd className="inline tabular-nums">{istDate(o.placedAt ?? o.createdAt)}</dd>
          </div>
          {o.deliveredAt && (
            <div>
              <dt className="inline">Delivered: </dt>
              <dd className="inline tabular-nums">{istDate(o.deliveredAt)}</dd>
            </div>
          )}
        </dl>
      </header>

      {warning && <p className="mt-3 border-2 border-black px-3 py-2 text-sm font-bold uppercase">{warning}</p>}

      <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2 print:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase">Billed and shipped to</p>
          <ShipTo o={o} landmark={false} />
        </div>
        <div className="sm:text-right print:text-right">
          <p className="text-xs font-semibold uppercase">Payment</p>
          <p className="mt-1">{o.paymentMode === "cod" ? "Cash on delivery" : "Online"}</p>
          <p className="font-semibold">{o.totalPaise === 0 ? "Nothing to pay" : STORE_PAYMENT_STATUS_LABELS[o.paymentStatus]}</p>
        </div>
      </div>

      <table className="mt-5 w-full border-collapse text-sm">
        <thead className="print:table-header-group">
          <tr className="border-b border-black text-left">
            <th scope="col" className="py-1.5 pr-2">Item</th>
            <th scope="col" className="py-1.5 pr-2 text-right">Qty</th>
            <th scope="col" className="py-1.5 pr-2 text-right">Price</th>
            <th scope="col" className="py-1.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {o.items.map((it) => (
            <tr key={it.id} className="break-inside-avoid border-b border-black/30">
              <td className="py-1.5 pr-2">
                {it.name}
                {it.sku && <span className="block text-xs tabular-nums">{it.sku}</span>}
              </td>
              <td className="py-1.5 pr-2 text-right align-top tabular-nums">{it.qty}</td>
              <td className="py-1.5 pr-2 text-right align-top tabular-nums">{formatINR(it.unitPricePaise)}</td>
              <td className="py-1.5 text-right align-top tabular-nums">{formatINR(it.lineTotalPaise)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="break-inside-avoid">
          <tr>
            <td colSpan={3} className="pt-2 pr-2 text-right">
              Subtotal ({units} {units === 1 ? "unit" : "units"})
            </td>
            <td className="pt-2 text-right tabular-nums">{formatINR(o.subtotalPaise)}</td>
          </tr>
          {o.discountPaise > 0 && (
            <tr>
              <td colSpan={3} className="py-0.5 pr-2 text-right">Coupon{o.couponCode ? ` ${o.couponCode}` : ""}</td>
              <td className="py-0.5 text-right tabular-nums">−{formatINR(o.discountPaise)}</td>
            </tr>
          )}
          <tr>
            <td colSpan={3} className="py-0.5 pr-2 text-right">Delivery</td>
            <td className="py-0.5 text-right tabular-nums">{o.deliveryFeePaise === 0 ? "Free" : formatINR(o.deliveryFeePaise)}</td>
          </tr>
          <tr className="border-t border-black text-base font-bold">
            <td colSpan={3} className="py-1.5 pr-2 text-right">Total</td>
            <td className="py-1.5 text-right tabular-nums">{formatINR(o.totalPaise)}</td>
          </tr>
          {due > 0 && o.status !== "cancelled" && o.status !== "returned" && (
            <tr className="font-semibold">
              <td colSpan={3} className="pr-2 text-right">To pay in cash on delivery</td>
              <td className="text-right tabular-nums">{formatINR(due)}</td>
            </tr>
          )}
        </tfoot>
      </table>

      <p className="mt-6 text-xs">All prices include GST. Sold and shipped by RUXs. For help with this order, open it in the RUXs app under Orders.</p>
    </article>
  );
}

/** Goes in the box: what to pack and the cash to collect. No prices. */
export function PackingSlipSheet({ o }: { o: SellerOrderSheet }) {
  const units = o.items.reduce((n, it) => n + it.qty, 0);
  const dead = o.status === "cancelled" || o.status === "awaiting_payment";
  return (
    <article className={SHEET}>
      <header className="flex items-start justify-between gap-4 border-b border-black pb-3">
        <div>
          <p className="text-lg font-bold">RUXs Store</p>
          <p className="text-sm">Packing slip</p>
        </div>
        <div className="text-right text-sm">
          <p className="text-base font-bold tabular-nums">{o.orderNumber}</p>
          <p className="tabular-nums">Ordered {istDate(o.placedAt ?? o.createdAt)}</p>
        </div>
      </header>

      {dead && (
        <p className="mt-3 border-2 border-black px-3 py-2 text-sm font-bold uppercase">
          {o.status === "cancelled" ? "Cancelled order. Do not pack." : "Not paid yet. Do not pack."}
        </p>
      )}

      <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2 print:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase">Ship to</p>
          <ShipTo o={o} landmark />
        </div>
        <div className="sm:text-right print:text-right">
          <p className="text-xs font-semibold uppercase">Payment</p>
          <p className="mt-1 text-base font-bold">
            {o.codToCollectPaise > 0 ? (
              <>
                Collect <span className="tabular-nums">{formatINR(o.codToCollectPaise)}</span> in cash
              </>
            ) : o.paymentStatus === "paid" || o.totalPaise === 0 ? (
              "Paid. Collect nothing."
            ) : (
              "Collect nothing."
            )}
          </p>
          {o.trackingNumber && <p className="mt-2 break-all tabular-nums">Tracking: {o.trackingNumber}</p>}
        </div>
      </div>

      {o.notes && (
        <p className="mt-4 break-words border border-black px-3 py-2 text-sm">
          <span className="font-semibold">Customer note:</span> {o.notes}
        </p>
      )}

      <table className="mt-5 w-full border-collapse text-sm">
        <thead className="print:table-header-group">
          <tr className="border-b border-black text-left">
            <th scope="col" className="w-14 py-1.5 pr-2">Packed</th>
            <th scope="col" className="py-1.5 pr-2">Item</th>
            <th scope="col" className="py-1.5 pr-2">SKU</th>
            <th scope="col" className="py-1.5 text-right">Qty</th>
          </tr>
        </thead>
        <tbody>
          {o.items.map((it) => (
            <tr key={it.id} className="break-inside-avoid border-b border-black/30">
              <td className="py-2 pr-2">
                <span className="block h-4 w-4 border border-black" aria-hidden="true" />
              </td>
              <td className="py-2 pr-2">{it.name}</td>
              <td className="py-2 pr-2 tabular-nums">{it.sku ?? "—"}</td>
              <td className="py-2 text-right text-base font-semibold tabular-nums">{it.qty}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="py-2 pr-2 text-right font-semibold">Total units</td>
            <td className="py-2 text-right text-base font-bold tabular-nums">{units}</td>
          </tr>
        </tfoot>
      </table>

      <p className="mt-6 text-xs">Shipped by RUXs. Questions about this order? Open it in the RUXs app under Orders.</p>
    </article>
  );
}
