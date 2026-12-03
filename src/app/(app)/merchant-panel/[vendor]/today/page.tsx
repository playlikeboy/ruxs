import Link from "next/link";
import { ArrowRight, BellRing, ChartColumn, Navigation, Package, Repeat, UtensilsCrossed, Wallet } from "lucide-react";
import { formatINR } from "@/core/money";
import { todayIST } from "@/core/time";
import { requireVendorModule } from "@/lib/auth/session";
import { VENDOR_TYPE_INFO, canUseModule } from "@/core/vendor-types";
import { SetupChecklist } from "@/features/vendor-types/components/setup-checklist";
import { Hint } from "@/components/ui/hint";
import { merchantHint } from "@/core/hints";
import { getServerEnv } from "@/lib/env";
import { MerchantAppCard } from "@/features/notifications/components/merchant-app-card";
import { getVendorProducts } from "@/features/products/queries";
import { getTodayOrders } from "@/features/orders/queries";
import { getDayChangesForVendor } from "@/features/day-changes/queries";
import { countActivePlansByProduct } from "@/features/subscriptions/queries";
import { countOpenShopOrders } from "@/features/shop-orders/queries";
import { computeVendorBalance } from "@/features/payouts/queries";
import { getVendorAssetOverview } from "@/features/assets/queries";
import { getCustomersForVendor } from "@/features/customers/queries";
import { BigCount } from "@/features/orders/components/big-count";
import { ProviderToday } from "@/features/bookings/components/provider-today";
import { WaterCanHub } from "@/features/assets/components/water-can-hub";
import { TiffinKitchenPrep } from "@/features/orders/components/tiffin-kitchen-prep";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Today" };

const CHANGE_LABEL: Record<string, { text: (qty: number) => string; tone: string }> = {
  skip: { text: () => "Skipped", tone: "bg-bg text-muted" },
  extra: { text: (q) => `+${q} extra`, tone: "bg-mint text-good" },
  qty: { text: (q) => `Qty ${q}`, tone: "bg-butter text-warn" },
};

/** A KPI tile links to its tool only when this role may open it. */
function KpiTile({ href, className, children }: { href: string | null; className: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={className}>{children}</Link> : <div className={className}>{children}</div>;
}

// Who made the change, in words a kitchen understands.
const SOURCE_LABEL: Record<string, string> = { link: "by the household", vendor: "by your team", pause: "plan paused" };

export default async function TodayPage({ params }: { params: Promise<{ vendor: string }> }) {
  const { vendor: slug } = await params;
  const access = await requireVendorModule(slug, "today");
  const today = todayIST();
  const type = access.vendorType;
  // Trainers, physios, mehndi artists and kids academies run on sessions, not deliveries.
  if (VENDOR_TYPE_INFO[type].fulfilment === "booking") {
    return (
      <>
        <div className="space-y-4 px-4 pt-4 sm:px-6 sm:pt-6">
          <SetupChecklist slug={slug} />
          <Hint id={`merchant-${type}`}>{merchantHint(type)}</Hint>
          <MerchantAppCard variant="nudge" vapidPublicKey={getServerEnv().VAPID_PUBLIC_KEY ?? null} testPath={`/merchant-panel/${slug}/today`} />
        </div>
        <ProviderToday slug={slug} />
      </>
    );
  }

  const isWater = type === "water";
  const isTiffin = type === "tiffin";
  const hasRun = canUseModule(type, "run");
  const hasPlans = canUseModule(type, "subscriptions");

  const [products, todayData, changes, planCounts, newOrders, balance, waterData] = await Promise.all([
    getVendorProducts(slug),
    getTodayOrders(slug, today),
    getDayChangesForVendor(slug, today),
    countActivePlansByProduct(slug, today),
    countOpenShopOrders(access.vendorId),
    access.role === "driver" ? null : computeVendorBalance(access.vendorId, access.vendor.commissionBps),
    isWater
      ? Promise.all([getVendorAssetOverview(slug), getCustomersForVendor(slug)])
      : null,
  ]);

  const countByProduct = new Map(todayData.counts.map((c) => [c.product.id, c]));
  // Only items that deliver today: active plans or orders already locked for today.
  const kitchen = products.filter((p) => countByProduct.has(p.id) || ((planCounts.get(p.id) ?? 0) > 0 && !p.archivedAt));
  const totalToPrepare = kitchen.reduce((s, p) => s + (countByProduct.get(p.id)?.confirmedQty ?? 0), 0);
  const deliveredByProduct = new Map<string, number>();
  for (const o of todayData.orders) {
    if (o.order.status === "delivered") deliveredByProduct.set(o.product.id, (deliveredByProduct.get(o.product.id) ?? 0) + 1);
  }
  const delivered = Array.from(deliveredByProduct.values()).reduce((s, n) => s + n, 0);
  const isDriver = access.role === "driver";
  const isOwner = access.role === "owner";
  const activePlans = Array.from(planCounts.values()).reduce((s, n) => s + n, 0);
  const menuItems = products.filter((p) => !p.archivedAt).length;
  const base = `/merchant-panel/${slug}`;

  const dateLabel = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

  const kpis = [
    {
      label: isWater ? "Cans to deliver today" : "To prepare today",
      value: String(totalToPrepare),
      sub: `${delivered} delivered`,
      href: hasRun ? `${base}/run` : `${base}/orders`,
      icon: Navigation,
    },
    {
      label: "New app orders",
      value: String(newOrders),
      sub: newOrders ? "Waiting for you" : "All caught up",
      href: `${base}/orders`,
      icon: BellRing,
      hot: newOrders > 0,
    },
    {
      label: hasPlans ? "Active plans" : "Catalogue items",
      value: String(hasPlans ? activePlans : menuItems),
      sub: hasPlans ? `${menuItems} catalogue items` : "Live in the app",
      // Plans are desk work and the catalogue is owner-only; others get a plain tile, not a 404.
      href: hasPlans ? (isDriver ? null : `${base}/subscriptions`) : isOwner ? `${base}/products` : null,
      icon: hasPlans ? Repeat : UtensilsCrossed,
    },
    ...(balance
      ? [
          {
            label: "Available to withdraw",
            value: formatINR(balance.availablePaise),
            sub: balance.pendingPaise ? `${formatINR(balance.pendingPaise)} pending` : "Online payments",
            href: `${base}/earnings`,
            icon: Wallet,
          },
        ]
      : []),
  ];

  // Water data extraction
  const assetOverview = waterData?.[0];
  const custList = waterData?.[1] ?? [];
  const canAsset = assetOverview?.assets.find((a) => a.asset === "can");
  const outstandingCans = canAsset?.outstanding ?? 0;
  const householdsHoldingCans = canAsset?.households ?? 0;

  // Tiffin data extraction
  const confirmedProducts = kitchen.map((p) => ({
    id: p.id,
    name: p.name,
    qty: countByProduct.get(p.id)?.confirmedQty ?? 0,
  }));
  const skipsToday = changes
    .filter((c) => c.change.kind === "skip")
    .map((c) => ({
      customerName: c.customer.name,
      flat: c.customer.flat,
      tower: c.customer.tower,
      society: c.customer.society,
      productName: c.product.name,
    }));

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{dateLabel}</p>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Today at {access.vendor.name}</h1>
        </div>
        {hasRun && (
          <ButtonLink href={`${base}/run`}>
            <Navigation className="h-4 w-4" aria-hidden="true" /> Start {VENDOR_TYPE_INFO[type].nouns.run?.toLowerCase() ?? "delivery run"}
          </ButtonLink>
        )}
      </div>

      <SetupChecklist slug={slug} />
      <Hint id={`merchant-${type}`}>{merchantHint(type)}</Hint>
      <MerchantAppCard variant="nudge" vapidPublicKey={getServerEnv().VAPID_PUBLIC_KEY ?? null} testPath={`${base}/today`} />

      {newOrders > 0 && (
        <Link href={`${base}/orders`} className="flex items-center gap-3 rounded-card border border-accent/30 bg-peach p-4 transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink">{newOrders} new {newOrders === 1 ? "order needs" : "orders need"} a reply</span>
            <span className="block text-sm text-muted">Accept or decline so households know what to expect.</span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
        </Link>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <KpiTile key={k.label} href={k.href} className={"group min-w-0 rounded-card border bg-surface p-4 transition-colors hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + ("hot" in k && k.hot ? "border-accent/40" : "border-line")}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-muted">{k.label}</p>
                <Icon className="h-4 w-4 shrink-0 text-muted group-hover:text-ink" aria-hidden="true" />
              </div>
              <p className="mt-2 break-words text-2xl font-bold tabular-nums text-ink sm:text-3xl">{k.value}</p>
              <p className="mt-0.5 text-xs text-muted">{k.sub}</p>
            </KpiTile>
          );
        })}
      </div>

      {/* Differentiated Component: Water Can & Bottle Fleet Hub */}
      {isWater && (
        <WaterCanHub
          slug={slug}
          customers={custList.map((c) => ({
            id: c.id,
            name: c.name,
            flat: c.flat,
            society: c.society,
          }))}
          outstandingCans={outstandingCans}
          householdsCount={householdsHoldingCans}
        />
      )}

      {/* Differentiated Component: Tiffin Kitchen Prep Sheet */}
      {isTiffin && (
        <div className="space-y-4">
          <TiffinKitchenPrep
            storeName={access.vendor.name}
            totalMeals={totalToPrepare}
            confirmedProducts={confirmedProducts}
            skipsToday={skipsToday}
          />
        </div>
      )}

      {/* Standard Product Prep Counts */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">
            {isWater ? "Water dispatch counts" : isTiffin ? "Tiffin portions to pack" : "Dispatch counts"}
          </h2>
          {hasRun && <Link href={`${base}/run`} className="text-sm font-semibold text-accent hover:underline">Run sheet →</Link>}
        </div>
        {kitchen.length === 0 ? (
          <div className="rounded-card border border-line bg-surface p-8 text-center">
            <p className="font-semibold text-ink">Nothing to deliver today</p>
            <p className="mt-1 text-sm text-muted">Counts appear here for items with active plans. Households subscribe from your store page.</p>
            {isOwner && <ButtonLink href={`${base}/products`} variant="secondary" className="mt-4">Manage items</ButtonLink>}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {kitchen.map((p) => {
              const stats = countByProduct.get(p.id);
              return (
                <BigCount
                  key={p.id}
                  product={p}
                  confirmedQty={stats?.confirmedQty ?? 0}
                  deliveredCount={deliveredByProduct.get(p.id) ?? 0}
                  skippedCount={stats?.skippedCount ?? 0}
                />
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Today&apos;s changes</h2>
            <span className="text-xs text-muted tabular-nums">{changes.length} {changes.length === 1 ? "change" : "changes"}</span>
          </div>
          {changes.length === 0 ? (
            <p className="rounded-card border border-line bg-surface p-5 text-sm text-muted">No skips or extras for today. Every plan delivers as usual.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {changes.map(({ change, customer, product }) => {
                const label = CHANGE_LABEL[change.kind] ?? CHANGE_LABEL.qty!;
                return (
                  <li key={change.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {customer.name} <span className="text-xs font-normal text-muted">· {customer.flat}{customer.tower !== "-" ? `, ${customer.tower}` : ""}</span>
                      </p>
                      <p className="truncate text-xs text-muted">
                        {product.name} · {SOURCE_LABEL[change.source] ?? change.source}
                        {change.isLate && <span className="ml-1 font-medium text-bad">· late</span>}
                      </p>
                    </div>
                    <span className={"shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold " + label.tone}>{label.text(change.qty)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Shortcuts</h2>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {[
              { module: "products" as const, label: VENDOR_TYPE_INFO[type].nouns.catalogue, href: `${base}/products`, icon: UtensilsCrossed },
              { module: "inventory" as const, label: VENDOR_TYPE_INFO[type].nouns.inventory ?? "Returnables", href: `${base}/inventory`, icon: Package },
              { module: "analytics" as const, label: "Analytics", href: `${base}/analytics`, icon: ChartColumn },
              { module: "earnings" as const, label: "Earnings", href: `${base}/earnings`, icon: Wallet },
            ]
              // Money and analytics are desk tools; drivers would only hit a 404.
              .filter((s) => canUseModule(type, s.module) && !(isDriver && (s.module === "earnings" || s.module === "analytics")) && (s.module !== "products" || isOwner))
              .map((s) => {
              const Icon = s.icon;
              return (
                <Link key={s.label} href={s.href} className="flex h-12 items-center gap-3 rounded-control border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span className="flex-1">{s.label}</span>
                  <ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
