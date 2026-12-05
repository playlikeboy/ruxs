import { cohortMatrix } from "@/core/analytics";
import type { TableSpec } from "@/components/charts/chart-card";
import type { FunnelStep } from "@/components/charts/funnel";
import type { AdminMain, AdminMisc, CohortData } from "./admin-queries";
import type { DimRow } from "./engine";
import { ADMIN_SOURCE_LABELS, ADMIN_SPLIT_LABELS, PAY_METHOD_LABELS, STATUS_GROUP_LABELS, TYPE_GROUP_LABELS, type AdminSource, type AdminSplit, type PayMethod, type StatusGroup, type TypeGroup } from "./filters";
import { PAY_PLAN, SOURCE_PLAN, STATUS_PLAN, cohortTableSpec, dimTable, funnelTable, heatTable, rankedPlan, stackTable, statusLabel, trendTable, type SeriesPlan } from "./view";

/** Chart inputs and tables for /admin/analytics, shared by the page and its CSV export. */

export const typeLabel = (r: DimRow) => TYPE_GROUP_LABELS[r.key as TypeGroup] ?? r.label;
export const sourceLabel = (r: DimRow) => ADMIN_SOURCE_LABELS[r.key as AdminSource] ?? r.label;
export const payLabel = (r: DimRow) => PAY_METHOD_LABELS[r.key as PayMethod] ?? r.label;
export const groupLabel = (r: DimRow) => STATUS_GROUP_LABELS[r.key as StatusGroup] ?? r.label;
export const rawStatusLabel = (r: DimRow) => {
  const [source, status = ""] = r.key.split(":");
  return `${ADMIN_SOURCE_LABELS[source as AdminSource] ?? source}: ${statusLabel(status).toLowerCase()}`;
};

/** Ten vendor-type groups, six hues: the five largest by sales get one each and the rest fold into "Other types". */
function typePlan(rows: readonly DimRow[]): SeriesPlan {
  const plan = rankedPlan(rows.map((r) => ({ ...r, label: typeLabel(r) })));
  return { ...plan, defs: plan.defs.map((d) => (d.key === "__other" ? { ...d, label: "Other types" } : d)) };
}

export function adminSplitPlan(main: AdminMain): SeriesPlan {
  const plans: Record<AdminSplit, SeriesPlan> = {
    type: typePlan(main.dims.type ?? []),
    source: SOURCE_PLAN,
    pay: PAY_PLAN,
    status: STATUS_PLAN,
    category: rankedPlan(main.dims.category ?? []),
  };
  return plans[main.split];
}

const LABELS = { orders: "Orders", households: "Households" };

export function adminMainTables(main: AdminMain): Record<string, TableSpec> {
  const d = main.dims;
  const list = [
    trendTable("trend", main, LABELS),
    stackTable("split", `Sales by ${ADMIN_SPLIT_LABELS[main.split].toLowerCase()} over time`, main, adminSplitPlan(main), "value"),
    dimTable("vendors", "Vendors", "Vendor", d.vendor ?? []),
    dimTable("areas", "Areas", "Area", d.area ?? []),
    dimTable("types", "Vendor types", "Vendor type", d.type ?? [], { label: typeLabel }),
    dimTable("categories", "Categories", "Category", d.category ?? []),
    dimTable("sources", "Order types", "Order type", d.source ?? [], { label: sourceLabel }),
    dimTable("payments", "Payment methods", "Payment method", d.pay ?? [], { label: payLabel }),
    dimTable("statuses", "Statuses", "Status", d.rawstatus ?? [], { label: rawStatusLabel, households: null }),
    heatTable("hours", d.heat ?? [], "Orders"),
  ];
  return Object.fromEntries(list.map((t) => [t.key, t]));
}

export function applicationFunnel(misc: AdminMisc): FunnelStep[] {
  const a = misc.applications;
  return [
    { label: "Applications received", value: a.received },
    { label: "Approved", value: a.approved },
    { label: "Approved and has a first order", value: a.firstOrder },
  ];
}

export function adminMiscTables(misc: AdminMisc): Record<string, TableSpec> {
  return { applications: funnelTable("applications", "Vendor applications", applicationFunnel(misc)) };
}

export function adminCohortTables(c: CohortData): Record<string, TableSpec> {
  return { cohorts: cohortTableSpec("cohorts", "Households", cohortMatrix(c.rows, c.lastMonth)) };
}
