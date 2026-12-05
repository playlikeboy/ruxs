import { WEEKDAYS, cohortMatrix } from "@/core/analytics";
import type { TableSpec } from "@/components/charts/chart-card";
import type { FunnelStep } from "@/components/charts/funnel";
import type { RankRow } from "@/components/charts/rank-bars";
import { VENDOR_TYPE_INFO, canUseModule, isKidsVendorType, type VendorType } from "@/core/vendor-types";
import type { CohortData } from "./admin-queries";
import type { DimRow, EngineResult } from "./engine";
import { MERCHANT_KIND_LABELS, MERCHANT_SPLIT_LABELS, PAY_METHOD_LABELS, STATUS_GROUP_LABELS, type MerchantKind, type MerchantSplit, type PayMethod, type StatusGroup } from "./filters";
import type { MerchantMain } from "./merchant-queries";
import { KIND_PLAN, PAY_PLAN, STATUS_PLAN, cohortTableSpec, dimTable, funnelTable, heatTable, stackTable, statusLabel, trendTable, type SeriesPlan } from "./view";

/** Chart inputs, wording and tables for the merchant analytics page, shared with its CSV export. */

export interface MerchantFlavour {
  /** Which order types this vendor type can have. More than one shows the "order type" filter and split. */
  kinds: MerchantKind[];
  payMethods: PayMethod[];
  /** "Orders" or "Bookings". */
  orders: string;
  /** The type's own word for its customers, e.g. "Subscribers". */
  customers: string;
  /** The type's own word for what it sells, e.g. "Menu". */
  items: string;
  hasPlans: boolean;
  booking: boolean;
  funnel: [string, string, string];
}

/** What the page shows and calls things for a vendor type. Pure. */
export function merchantFlavour(type: VendorType): MerchantFlavour {
  const info = VENDOR_TYPE_INFO[type];
  const base = { customers: info.nouns.customers, items: info.nouns.catalogueShort };
  if (info.fulfilment === "booking") {
    const kids = isKidsVendorType(type) || type === "kids";
    return {
      ...base,
      kinds: kids ? ["booking", "workshop"] : ["booking"],
      payMethods: kids ? ["kids_booking", "kids_pass"] : ["online", "pay_at_session"],
      orders: "Bookings",
      hasPlans: false,
      booking: true,
      funnel: ["Requested", "Confirmed", "Attended"],
    };
  }
  const hasPlans = canUseModule(type, "subscriptions");
  return {
    ...base,
    kinds: hasPlans ? ["plan", "order"] : ["order"],
    payMethods: hasPlans ? ["online", "cod", "monthly_bill"] : ["online", "cod"],
    orders: "Orders",
    hasPlans,
    booking: false,
    funnel: ["Placed", "Accepted", "Delivered"],
  };
}

export const kindLabel = (r: DimRow) => MERCHANT_KIND_LABELS[r.key as MerchantKind] ?? r.label;
export const payLabel = (r: DimRow) => PAY_METHOD_LABELS[r.key as PayMethod] ?? r.label;
export const groupLabel = (r: DimRow) => STATUS_GROUP_LABELS[r.key as StatusGroup] ?? r.label;
export const rawStatusLabel = (r: DimRow) => {
  const [kind, status = ""] = r.key.split(":");
  return `${MERCHANT_KIND_LABELS[kind as MerchantKind] ?? kind}: ${statusLabel(status).toLowerCase()}`;
};

export function merchantSplitPlan(split: MerchantSplit): SeriesPlan {
  return { kind: KIND_PLAN, pay: PAY_PLAN, status: STATUS_PLAN }[split];
}

/** Sales by weekday, Monday first (an ordered axis, so it is not re-sorted by size). */
export function weekdayRows(rows: readonly DimRow[]): RankRow[] {
  return WEEKDAYS.map((label, i) => {
    const r = rows.find((x) => x.key === String(i + 1));
    return { key: String(i + 1), label, value: r?.valuePaise ?? 0, note: r ? `${r.n.toLocaleString("en-IN")} counted` : undefined };
  });
}

export function merchantFunnel(main: MerchantMain, flavour: MerchantFlavour): FunnelStep[] {
  const x = main.total.x;
  return [
    { label: flavour.funnel[0], value: x.s1 ?? 0 },
    { label: flavour.funnel[1], value: x.s2 ?? 0 },
    { label: flavour.funnel[2], value: x.s3 ?? 0 },
  ];
}

export function merchantMainTables(main: MerchantMain, flavour: MerchantFlavour): Record<string, TableSpec> {
  const d = main.dims;
  const who = { households: flavour.customers };
  const weekday = dimTable(
    "weekdays",
    "Weekdays",
    "Weekday",
    WEEKDAYS.map((_, i) => d.weekday?.find((r) => r.key === String(i + 1))).filter((r): r is DimRow => Boolean(r)),
    { label: (r) => ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][Number(r.key) - 1] ?? r.key, orders: flavour.orders, ...who }
  );
  const list = [
    trendTable("trend", main, { orders: flavour.orders, households: flavour.customers }),
    stackTable("split", `Sales by ${MERCHANT_SPLIT_LABELS[main.split].toLowerCase()} over time`, main, merchantSplitPlan(main.split), "value"),
    dimTable("customers", flavour.customers, "Name", d.customer ?? [], { orders: flavour.orders, households: null }),
    weekday,
    dimTable("kinds", "Order types", "Order type", d.kind ?? [], { label: kindLabel, orders: flavour.orders, ...who }),
    dimTable("payments", "Payment methods", "Payment method", d.pay ?? [], { label: payLabel, orders: flavour.orders, ...who }),
    dimTable("statuses", "Statuses", "Status", d.rawstatus ?? [], { label: rawStatusLabel, orders: flavour.orders, households: null }),
    heatTable("hours", d.heat ?? [], flavour.orders),
    funnelTable("funnel", "Funnel", merchantFunnel(main, flavour)),
  ];
  return Object.fromEntries(list.map((t) => [t.key, t]));
}

export function merchantItemTables(items: EngineResult, flavour: MerchantFlavour): Record<string, TableSpec> {
  return { items: dimTable("items", flavour.items, "Name", items.dims.item ?? [], { orders: flavour.booking ? "Bookings" : "Lines", units: !flavour.booking, households: flavour.customers }) };
}

export function merchantCohortTables(c: CohortData, flavour: MerchantFlavour): Record<string, TableSpec> {
  return { cohorts: cohortTableSpec("cohorts", flavour.customers, cohortMatrix(c.rows, c.lastMonth)) };
}
