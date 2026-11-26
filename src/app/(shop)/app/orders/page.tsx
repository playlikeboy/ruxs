import Link from "next/link";
import { ReceiptIndianRupee } from "lucide-react";
import { formatINR } from "@/core/money";
import { getMyOrders } from "@/features/consumer/queries";
import { StatusPill } from "@/features/consumer/components/status-pill";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { LinkTabs } from "@/components/app-ui/link-tabs";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Orders" };

const ORDER_TABS = [
  { key: "deliveries", label: "Deliveries", href: "/app/orders" },
  { key: "store", label: "RUXs Store", href: "/app/kids/shop/orders" },
];

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

export default async function OrdersPage() {
  const orders = await getMyOrders();

  return (
    <div className="pb-10">
      <ScreenHeader title="Orders" back="/app/account" backLabel="Back to Account" />
      <div className="space-y-4 px-4 pt-4">
        <LinkTabs label="Order type" items={ORDER_TABS} active="deliveries" />

        {orders.length === 0 ? (
          <AppEmptyState
            icon={ReceiptIndianRupee}
            title="No orders yet"
            body="One-time orders from local stores show up here."
            action={
              <Link href="/app" className={actionClass()}>
                Start exploring
              </Link>
            }
          />
        ) : (
          <ListGroup label="Your orders">
            {orders.map(({ order, vendorName, items }) => {
              const first = items[0];
              const summary = first ? `${first.qty} × ${first.name}${items.length > 1 ? ` +${items.length - 1} more` : ""}` : order.number;
              return (
                <ListRow
                  key={order.id}
                  href={`/app/orders/${order.id}`}
                  title={vendorName}
                  sub={`${summary} · ${dateFmt.format(order.createdAt)}`}
                  trailing={
                    <span className="flex flex-col items-end gap-1">
                      <StatusPill status={order.status} />
                      <span className="text-[13px] font-semibold tabular-nums text-ink">{formatINR(order.totalPaise)}</span>
                    </span>
                  }
                />
              );
            })}
          </ListGroup>
        )}
      </div>
    </div>
  );
}
