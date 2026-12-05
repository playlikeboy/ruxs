import { cohortMatrix } from "@/core/analytics";
import type { TableSpec } from "@/components/charts/chart-card";
import type { FunnelStep } from "@/components/charts/funnel";
import type { CohortData } from "./admin-queries";
import type { DimRow, EngineResult } from "./engine";
import { SELLER_SPLIT_LABELS, type SellerSplit } from "./filters";
import type { SellerMain } from "./seller-queries";
import { PAY_PLAN, cohortTableSpec, dimTable, fixedPlan, funnelTable, heatTable, rankedPlan, stackTable, statusLabel, trendTable, type SeriesPlan } from "./view";

/** Chart inputs and tables for /seller-portal/analytics, shared by the page and its CSV export. */

const STATUS_TEXT: Record<string, string> = {
  delivered: "Delivered",
  out_for_delivery: "Out for delivery",
  packed: "Packed",
  placed: "Placed",
  returned: "Returned",
  cancelled: "Cancelled",
  awaiting_payment: "Awaiting payment",
};
export const storeStatusLabel = (r: DimRow) => STATUS_TEXT[r.key] ?? statusLabel(r.key);
export const storePayLabel = (r: DimRow) => (r.key === "cod" ? "Cash on delivery" : r.key === "online" ? "Online" : statusLabel(r.key));
export const couponUseLabel = (r: DimRow) => (r.key === "yes" ? "With a coupon" : "No coupon");

export const STORE_STATUS_PLAN = fixedPlan(
  ["delivered", "out_for_delivery", "packed", "placed", "returned", "cancelled"].map((k) => [k, STATUS_TEXT[k]!]),
  "Awaiting payment"
);
const COUPON_PLAN = fixedPlan([
  ["yes", "With a coupon"],
  ["no", "No coupon"],
]);

export function sellerSplitPlan(main: SellerMain): SeriesPlan {
  const plans: Record<SellerSplit, SeriesPlan> = {
    pay: PAY_PLAN,
    status: STORE_STATUS_PLAN,
    zone: rankedPlan(main.dims.zone ?? []),
    coupon: COUPON_PLAN,
  };
  return plans[main.split];
}

const LABELS = { orders: "Orders", households: "Customers" };

export function sellerFunnel(main: SellerMain): FunnelStep[] {
  const x = main.total.x;
  return [
    { label: "Placed", value: x.f_placed ?? 0 },
    { label: "Paid", value: x.f_paid ?? 0, note: "cash orders are paid on delivery" },
    { label: "Shipped", value: x.f_shipped ?? 0 },
    { label: "Delivered", value: x.f_delivered ?? 0 },
    { label: "Returned", value: x.f_returned ?? 0 },
  ];
}

export function sellerMainTables(main: SellerMain): Record<string, TableSpec> {
  const d = main.dims;
  const list = [
    trendTable("trend", main, LABELS),
    stackTable("split", `Sales by ${SELLER_SPLIT_LABELS[main.split].toLowerCase()} over time`, main, sellerSplitPlan(main), "value"),
    dimTable("states", "States", "State", d.state ?? [], { households: "Customers" }),
    dimTable("zones", "Shipping zones", "Zone", d.zone ?? [], { households: "Customers" }),
    dimTable("payments", "Payment methods", "Payment method", d.pay ?? [], { label: storePayLabel, households: "Customers" }),
    dimTable("statuses", "Order statuses", "Status", d.status ?? [], { label: storeStatusLabel, households: null }),
    dimTable("coupons", "Coupons", "Coupon code", d.coupon ?? [], { households: "Customers" }),
    heatTable("hours", d.heat ?? [], "Orders"),
    funnelTable("funnel", "Order funnel", sellerFunnel(main)),
  ];
  return Object.fromEntries(list.map((t) => [t.key, t]));
}

export function sellerItemTables(items: EngineResult): Record<string, TableSpec> {
  const opts = { orders: "Order lines", units: true, households: "Customers" } as const;
  const list = [
    dimTable("products", "Products", "Product", items.dims.product ?? [], opts),
    dimTable("categories", "Categories", "Category", items.dims.category ?? [], opts),
    dimTable("ages", "Age bands", "Starting age", items.dims.age ?? [], opts),
  ];
  return Object.fromEntries(list.map((t) => [t.key, t]));
}

export function sellerCohortTables(c: CohortData): Record<string, TableSpec> {
  return { cohorts: cohortTableSpec("cohorts", "Customers", cohortMatrix(c.rows, c.lastMonth)) };
}
