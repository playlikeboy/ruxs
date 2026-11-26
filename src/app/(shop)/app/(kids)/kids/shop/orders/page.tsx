import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { getMyStoreOrders } from "@/features/store/queries";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { StoreProductImage } from "@/features/store/components/store-product-card";
import { StoreStatusPill, paymentLine } from "@/features/store/components/store-status";
import { LinkTabs } from "@/components/app-ui/link-tabs";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { formatINR } from "@/core/money";

export const metadata: Metadata = { title: "Store orders · RUXs Kids" };

const ORDER_TABS = [
  { key: "deliveries", label: "Deliveries", href: "/app/orders" },
  { key: "store", label: "RUXs Store", href: "/app/kids/shop/orders" },
];

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export default async function StoreOrdersPage() {
  const orders = await getMyStoreOrders();

  return (
    <>
      <StoreBar title="Orders" back="/app/account" backLabel="Back to Account" />
      <div className="space-y-4 pt-4">
        <LinkTabs label="Order type" items={ORDER_TABS} active="store" tone="kids" />
        {orders.length === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={Package}
            title="No store orders yet"
            body="Orders from the RUXs Store show up here."
            action={
              <Link href="/app/kids/shop" className={actionClass("kids")}>
                Browse the store
              </Link>
            }
          />
        ) : (
          <ListGroup label="RUXs Store orders" tone="kids">
            {orders.map((o) => {
              const more = o.itemCount > 1 ? ` +${o.itemCount - 1} more` : "";
              return (
                <ListRow
                  key={o.id}
                  tone="kids"
                  href={`/app/kids/shop/orders/${o.id}`}
                  media={<StoreProductImage src={o.firstItemImage} alt="" className="h-12 w-12" />}
                  title={`${o.firstItemName ?? `Order ${o.orderNumber}`}${more}`}
                  sub={`${formatINR(o.totalPaise)} · ${dateFmt.format(o.createdAt)} · ${paymentLine(o.paymentMode, o.paymentStatus)}`}
                  trailing={<StoreStatusPill status={o.status} label={o.statusLabel} />}
                />
              );
            })}
          </ListGroup>
        )}
      </div>
    </>
  );
}
