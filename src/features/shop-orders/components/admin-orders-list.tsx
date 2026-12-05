"use client";

import Link from "next/link";
import { formatINR } from "@/core/money";
import { StatusPill } from "@/features/consumer/components/status-pill";
import { dayLabelIST } from "@/core/time";
import { AdminExportCsvLink } from "@/features/admin/components/export-button";

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

interface OrderItem {
  id: string;
  name: string;
  qty: number;
  unitPricePaise?: number;
}

interface AdminOrderRow {
  order: {
    id: string;
    number: string;
    createdAt: Date;
    paymentMode: string;
    paymentStatus: string;
    status: string;
    deliverOn: string;
    address: string;
    totalPaise: number;
  };
  items: OrderItem[];
  vendorName: string;
  vendorSlug: string;
  customerName: string;
}

function paymentText(order: { paymentMode: string; paymentStatus: string }) {
  if (order.paymentMode === "online") return `Online · ${order.paymentStatus.replaceAll("_", " ")}`;
  if (order.paymentStatus === "refund_due") return "Refund due";
  return order.paymentMode === "cod" ? "Pay on delivery" : "Monthly bill";
}

export function AdminOrdersList({ orders }: { orders: AdminOrderRow[] }) {

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <AdminExportCsvLink resource="orders" />
      </div>

      {/* Phone: one card per order, the whole card opens the order. */}
      <ul className="space-y-2 md:hidden">
        {orders.map(({ order, items, vendorName, customerName }) => (
          <li key={order.id}>
            <Link
              href={`/admin/orders/${order.id}`}
              className="block space-y-2 rounded-card border border-line bg-surface p-4 transition hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{vendorName}</p>
                  <p className="truncate text-sm text-muted">for {customerName}</p>
                </div>
                <StatusPill status={order.status} />
              </div>
              <p className="line-clamp-2 text-sm text-muted">{items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
              <div className="flex items-center justify-between gap-3 border-t border-line/60 pt-2 text-xs text-muted">
                <span className="min-w-0 truncate">
                  <span className="font-mono text-ink">{order.number}</span> · {timeFmt.format(new Date(order.createdAt))} · {paymentText(order)}
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{formatINR(order.totalPaise)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-card border border-line bg-surface md:block">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-line bg-bg text-xs font-semibold text-muted">
            <tr>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Order</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Store and household</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Items</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Deliver</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Payment</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">Total</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {orders.map(({ order, items, vendorName, vendorSlug, customerName }) => (
              <tr key={order.id} className="transition-colors hover:bg-bg/60">
                <td className="px-4 py-3 align-top">
                  <Link href={`/admin/orders/${order.id}`} className="font-mono text-[13px] font-semibold text-accent hover:underline">
                    {order.number}
                  </Link>
                  <p className="mt-0.5 whitespace-nowrap text-xs text-muted">{timeFmt.format(new Date(order.createdAt))}</p>
                </td>
                <td className="max-w-[220px] px-4 py-3 align-top">
                  <Link href={`/merchant-panel/${vendorSlug}/orders`} className="block truncate font-medium text-ink hover:underline">
                    {vendorName}
                  </Link>
                  <p className="truncate text-xs text-muted">for {customerName}</p>
                </td>
                <td className="max-w-[260px] px-4 py-3 align-top text-muted">
                  <p className="line-clamp-2">{items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-muted">{dayLabelIST(order.deliverOn)}</td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-muted">{paymentText(order)}</td>
                <td className="px-4 py-3 text-right align-top font-semibold tabular-nums text-ink">{formatINR(order.totalPaise)}</td>
                <td className="px-4 py-3 align-top">
                  <StatusPill status={order.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
