import type { Metadata } from "next";
import { Package, ReceiptText } from "lucide-react";
import { getMyStoreOrders } from "@/features/store/queries";
import { StoreProductImage } from "@/features/store/components/store-product-card";
import { StoreStatusPill, isActiveStoreOrder } from "@/features/store/components/store-status";
import { ActivityScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Section } from "@/components/app-ui/section";
import { Thumb } from "@/components/app-ui/thumb";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
import { formatINR } from "@/core/money";
import type { StoreOrderSummary } from "@/features/store/types";

export const metadata: Metadata = { title: "Store orders · RUXs" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function OrderRows({ label, orders }: { label: string; orders: StoreOrderSummary[] }) {
  return (
    <ListGroup label={label}>
      {orders.map((o) => {
        const more = o.itemCount > 1 ? ` +${o.itemCount - 1} more` : "";
        return (
          <ListRow
            key={o.id}
            href={`/app/kids/shop/orders/${o.id}`}
            media={<Thumb size="md" cover={<StoreProductImage src={o.firstItemImage} alt="" hint={o.firstItemName ?? undefined} className="h-full w-full" />} />}
            title={`${o.firstItemName ?? `Order ${o.orderNumber}`}${more}`}
            status={<StoreStatusPill status={o.status} label={o.statusLabel} />}
            sub={`${formatINR(o.totalPaise)} · ${dateFmt.format(o.createdAt)}`}
          />
        );
      })}
    </ListGroup>
  );
}

/** RUXs Store orders: Activity. Active and Past groups, then a row back to local store orders (mirrors /app/orders). */
export default async function StoreOrdersPage() {
  const orders = await getMyStoreOrders();
  const active = orders.filter((o) => isActiveStoreOrder(o.status));
  const past = orders.filter((o) => !isActiveStoreOrder(o.status));

  return (
    <ActivityScreen
      header={<ScreenHeader title="RUXs Store orders" back="/app/account" backLabel="Back to Account" />}
    >
      {orders.length === 0 ? (
        <AppEmptyState
          icon={Package}
          title="No store orders yet"
          body="Kits and toys you order from the RUXs Store show up here."
          action={
            <AppButtonLink href="/app/kids/shop" variant="secondary">
              Browse the store
            </AppButtonLink>
          }
        />
      ) : (
        <>
          {active.length > 0 && (
            <Section title="Active">
              <OrderRows label="Active store orders" orders={active} />
            </Section>
          )}
          {past.length > 0 && (
            <Section title="Past">
              <OrderRows label="Past store orders" orders={past} />
            </Section>
          )}
        </>
      )}

      <ListGroup label="Other orders">
        <ListRow href="/app/orders" icon={ReceiptText} title="Local store orders" sub="Tiffin, milk, water and daily needs" />
      </ListGroup>
    </ActivityScreen>
  );
}
