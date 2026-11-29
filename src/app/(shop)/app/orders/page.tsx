import { Compass, Package, ReceiptText } from "lucide-react";
import { formatINR } from "@/core/money";
import { isOpenStatus, type ShopOrderStatus } from "@/core/shop";
import { addDaysIST, todayIST } from "@/core/time";
import { getMyOrders } from "@/features/consumer/queries";
import { OrderStatusPill } from "@/features/consumer/components/status-pill";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { LinkTabs } from "@/components/app-ui/link-tabs";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";

export const metadata = { title: "Orders" };

type OrderRow = Awaited<ReturnType<typeof getMyOrders>>[number];

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

/** Newest first, bucketed by when the order was placed: Today, This week, Earlier. */
function byTime(rows: OrderRow[]) {
  const today = todayIST();
  const weekAgo = addDaysIST(today, -6);
  const groups: { title: string; rows: OrderRow[] }[] = [
    { title: "Today", rows: [] },
    { title: "This week", rows: [] },
    { title: "Earlier", rows: [] },
  ];
  for (const r of rows) {
    const day = todayIST(r.order.createdAt);
    groups[day === today ? 0 : day >= weekAgo ? 1 : 2]!.rows.push(r);
  }
  return groups.filter((g) => g.rows.length > 0);
}

/** Still needs something: on its way, or waiting for the household to pay. */
function isActive(status: string): boolean {
  return status === "awaiting_payment" || isOpenStatus(status as ShopOrderStatus);
}

/** What was ordered; the date only where the section title does not already say it. */
function summary({ order, items }: OrderRow, withDate: boolean): string {
  const first = items[0];
  const what = first ? `${first.qty} × ${first.name}${items.length > 1 ? ` +${items.length - 1}` : ""}` : order.number;
  return withDate ? `${dateFmt.format(order.createdAt)} · ${what}` : what;
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view: rawView } = await searchParams;
  const view = rawView === "past" ? "past" : "active";
  const orders = await getMyOrders();
  const active = orders.filter((o) => isActive(o.order.status));
  const past = orders.filter((o) => !isActive(o.order.status));
  const shown = view === "past" ? past : active;

  return (
    <ActivityScreen
      header={<ScreenHeader title="Orders" back="/app/account" backLabel="Back to Account" />}
      tabs={
        orders.length > 0 ? (
          <LinkTabs
            label="Orders"
            active={view}
            items={[
              { key: "active", label: "Active", href: "/app/orders", count: active.length },
              { key: "past", label: "Past", href: "/app/orders?view=past", count: past.length },
            ]}
          />
        ) : undefined
      }
    >
      {orders.length === 0 ? (
        <AppEmptyState
          icon={ReceiptText}
          title="No orders yet"
          body="Orders from local stores show up here, with their status."
          action={
            <AppButtonLink href="/app" icon={Compass}>
              Explore stores
            </AppButtonLink>
          }
        />
      ) : shown.length === 0 ? (
        <AppEmptyState
          size="compact"
          framed
          icon={ReceiptText}
          title={view === "past" ? "No past orders" : "Nothing on the way"}
          body={view === "past" ? "Delivered and cancelled orders show up here." : "Orders you place show here until they arrive."}
          action={
            <AppButtonLink variant="secondary" href={view === "past" ? "/app/orders" : "/app/orders?view=past"}>
              {view === "past" ? "See active orders" : "See past orders"}
            </AppButtonLink>
          }
        />
      ) : (
        byTime(shown).map((g) => (
          <Section key={g.title} title={g.title}>
            <ListGroup label={`${g.title} orders`}>
              {g.rows.map((r) => (
                <ListRow
                  key={r.order.id}
                  href={`/app/orders/${r.order.id}`}
                  icon={ReceiptText}
                  title={r.vendorName}
                  status={<OrderStatusPill status={r.order.status} />}
                  sub={summary(r, g.title !== "Today")}
                  trailing={<span className="text-ui-body font-semibold tabular-nums text-ink">{formatINR(r.order.totalPaise)}</span>}
                />
              ))}
            </ListGroup>
          </Section>
        ))
      )}

      <ListGroup label="Other orders">
        <ListRow href="/app/kids/shop/orders" icon={Package} title="RUXs Store orders" sub="Toys, kits and books" />
      </ListGroup>
    </ActivityScreen>
  );
}
