import { averagePaise, bucketLabel, formatDay, formatMonth, periodDays, sharePermille, type Granularity, type Period } from "@/core/analytics";
import type { TableSpec } from "@/components/charts/chart-card";
import type { TableColumn, TableRow } from "@/components/charts/data-table";
import { OTHER, PREVIOUS, SERIES, type SeriesDef } from "@/components/charts/palette";
import type { RankRow } from "@/components/charts/rank-bars";
import type { Segment } from "@/components/charts/segmented-bar";
import type { TimeSeries } from "@/components/charts/time-chart";
import type { Agg, DimRow, EngineResult } from "./engine";
import {
  ADMIN_SOURCE_LABELS,
  MERCHANT_KIND_LABELS,
  PAY_METHOD_LABELS,
  STATUS_GROUP_LABELS,
  type AdminSource,
  type MerchantKind,
  type PayMethod,
  type StatusGroup,
} from "./filters";

/**
 * Turns engine results into chart inputs and table specs. Pure: used by the
 * pages and by the CSV export routes, so a chart, its table and its download
 * always show the same numbers.
 */

export type Metric = "value" | "orders" | "households";
export const metricOf = (a: Agg, m: Metric) => (m === "value" ? a.valuePaise : m === "orders" ? a.n : a.households);

/** "vs previous 30 days" for the KPI deltas; null when comparison is off. */
export function compareLabel(period: Period, previous: Period | null): string | null {
  if (!previous) return null;
  const days = periodDays(period);
  return days === 1 ? "vs the day before" : `vs previous ${days} days`;
}

export function axisTicks(result: EngineResult): { labels: string[]; ticks: string[] } {
  const g: Granularity = result.granularity;
  return {
    labels: result.buckets.map((b) => bucketLabel(b.bucket, g)),
    ticks: result.buckets.map((b) => (g === "month" ? formatMonth(b.bucket).slice(0, 3) : formatDay(b.bucket))),
  };
}

/** The headline line, with the previous period as a second, muted line when it was loaded. */
export function trendSeries(result: EngineResult, metric: Metric, label: string): TimeSeries[] {
  const out: TimeSeries[] = [{ key: "cur", label, color: SERIES[0], values: result.buckets.map((b) => metricOf(b, metric)) }];
  if (result.prevBuckets) out.push({ key: "prev", label: "Previous period", color: PREVIOUS, values: result.prevBuckets.map((b) => metricOf(b, metric)) });
  return out;
}

// ── Series: which colour an entity wears ─────────────────────────────────────

export interface SeriesPlan {
  defs: SeriesDef[];
  /** Maps a raw key to the series it is drawn in. */
  fold: (key: string) => string;
}

export function fixedPlan(entries: [string, string][], otherLabel = "Other"): SeriesPlan {
  const defs = entries.slice(0, SERIES.length).map(([key, label], i) => ({ key, label, color: SERIES[i]! }));
  const known = new Set(defs.map((d) => d.key));
  return { defs: [...defs, { key: "__other", label: otherLabel, color: OTHER }], fold: (k) => (known.has(k) ? k : "__other") };
}

export const SOURCE_PLAN = fixedPlan((Object.keys(ADMIN_SOURCE_LABELS) as AdminSource[]).map((k) => [k, ADMIN_SOURCE_LABELS[k]]));
export const PAY_PLAN = fixedPlan((Object.keys(PAY_METHOD_LABELS) as PayMethod[]).map((k) => [k, PAY_METHOD_LABELS[k]]));
export const STATUS_PLAN = fixedPlan((Object.keys(STATUS_GROUP_LABELS) as StatusGroup[]).map((k) => [k, STATUS_GROUP_LABELS[k]]));
export const KIND_PLAN = fixedPlan((Object.keys(MERCHANT_KIND_LABELS) as MerchantKind[]).map((k) => [k, MERCHANT_KIND_LABELS[k]]));

/**
 * For open-ended dimensions (categories, zones): the five largest by sales
 * get a hue in size order and the rest fold into "Other". The palette has six
 * validated hues and is never extended.
 */
export function rankedPlan(rows: readonly DimRow[], keep = 5): SeriesPlan {
  const sorted = [...rows].sort((a, b) => b.valuePaise - a.valuePaise || b.rows - a.rows || a.label.localeCompare(b.label));
  return fixedPlan(
    sorted.slice(0, keep).map((r) => [r.key, r.label]),
    "Other"
  );
}

/** Stacked series per bucket from the engine's (bucket, key) rows. Series with no data are dropped, keeping the others' colours. */
export function stackSeries(result: EngineResult, plan: SeriesPlan, metric: Metric): TimeSeries[] {
  const index = new Map(result.buckets.map((b, i) => [b.bucket, i]));
  const values = new Map(plan.defs.map((d) => [d.key, result.buckets.map(() => 0)]));
  for (const row of result.stack) {
    const i = index.get(row.bucket);
    const list = values.get(plan.fold(row.key));
    if (i === undefined || !list) continue;
    list[i] = (list[i] ?? 0) + metricOf(row, metric);
  }
  return plan.defs.map((d) => ({ ...d, values: values.get(d.key)! })).filter((s) => s.values.some((v) => v > 0));
}

/** Parts of a whole from one dimension, in the plan's fixed order. */
export function mixSegments(rows: readonly DimRow[], plan: SeriesPlan, metric: Metric | "rows"): Segment[] {
  const totals = new Map(plan.defs.map((d) => [d.key, 0]));
  for (const r of rows) {
    const k = plan.fold(r.key);
    totals.set(k, (totals.get(k) ?? 0) + (metric === "rows" ? r.rows : metricOf(r, metric)));
  }
  return plan.defs.map((d) => ({ ...d, value: totals.get(d.key) ?? 0 })).filter((s) => s.value > 0);
}

export function rankRows(rows: readonly DimRow[], metric: Metric, limit: number, label: (r: DimRow) => string = (r) => r.label, unit = "orders"): RankRow[] {
  return [...rows]
    .sort((a, b) => metricOf(b, metric) - metricOf(a, metric) || a.label.localeCompare(b.label))
    .filter((r) => metricOf(r, metric) > 0)
    .slice(0, limit)
    .map((r) => ({ key: r.key, label: label(r), value: metricOf(r, metric), note: metric === "value" ? `${r.n.toLocaleString("en-IN")} ${r.n === 1 ? unit.replace(/s$/, "") : unit}` : undefined }));
}

/** [weekday][hour] order counts from "isodow|hour" keys. Every row counts, whatever its status: this is when people order. */
export function heatCells(rows: readonly DimRow[]): number[][] {
  const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const r of rows) {
    const [d, h] = r.key.split("|").map(Number);
    if (d && d >= 1 && d <= 7 && h !== undefined && h >= 0 && h <= 23) cells[d - 1]![h] = r.rows;
  }
  return cells;
}

// ── Tables ───────────────────────────────────────────────────────────────────

const col = (key: string, label: string, kind: TableColumn["kind"]): TableColumn => ({ key, label, kind });

export function trendTable(key: string, result: EngineResult, labels: { orders: string; households: string }): TableSpec {
  const columns = [
    col("period", "Period", "text"),
    col("from", "Starts", "text"),
    col("orders", labels.orders, "int"),
    col("sales", "Sales", "inr"),
    col("households", labels.households, "int"),
    col("new", `New ${labels.households.toLowerCase()}`, "int"),
    col("all", "All rows", "int"),
  ];
  if (result.prevBuckets) columns.push(col("prev_sales", "Sales, previous period", "inr"), col("prev_orders", `${labels.orders}, previous period`, "int"));
  const rows: TableRow[] = result.buckets.map((b, i) => ({
    period: bucketLabel(b.bucket, result.granularity),
    from: b.bucket,
    orders: b.n,
    sales: b.valuePaise,
    households: b.households,
    new: b.newHouseholds,
    all: b.rows,
    ...(result.prevBuckets ? { prev_sales: result.prevBuckets[i]?.valuePaise ?? 0, prev_orders: result.prevBuckets[i]?.n ?? 0 } : {}),
  }));
  return { key, title: "By period", columns, rows };
}

/** One row per value of a dimension. */
export function dimTable(
  key: string,
  title: string,
  first: string,
  rows: readonly DimRow[],
  opts: { label?: (r: DimRow) => string; orders?: string; households?: string | null; units?: boolean } = {}
): TableSpec {
  const total = rows.reduce((n, r) => n + r.valuePaise, 0);
  const columns = [col("name", first, "text"), col("orders", opts.orders ?? "Orders", "int")];
  if (opts.units) columns.push(col("units", "Units", "int"));
  columns.push(col("sales", "Sales", "inr"), col("share", "Share of sales", "share"), col("avg", "Average", "inr"));
  if (opts.households !== null) columns.push(col("households", opts.households ?? "Households", "int"));
  columns.push(col("all", "All rows", "int"));
  return {
    key,
    title,
    columns,
    rows: rows.map((r) => ({
      name: opts.label ? opts.label(r) : r.label,
      orders: r.n,
      units: r.units,
      sales: r.valuePaise,
      share: sharePermille(r.valuePaise, total),
      avg: averagePaise(r.valuePaise, r.n),
      households: r.households,
      all: r.rows,
    })),
  };
}

export function stackTable(key: string, title: string, result: EngineResult, plan: SeriesPlan, metric: Metric): TableSpec {
  const series = stackSeries(result, plan, metric);
  const kind: TableColumn["kind"] = metric === "value" ? "inr" : "int";
  return {
    key,
    title,
    columns: [col("period", "Period", "text"), col("from", "Starts", "text"), ...series.map((s) => col(s.key, s.label, kind)), col("total", "Total", kind)],
    rows: result.buckets.map((b, i) => ({
      period: bucketLabel(b.bucket, result.granularity),
      from: b.bucket,
      ...Object.fromEntries(series.map((s) => [s.key, s.values[i] ?? 0])),
      total: series.reduce((n, s) => n + (s.values[i] ?? 0), 0),
    })),
  };
}

export function heatTable(key: string, rows: readonly DimRow[], unit: string): TableSpec {
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const cells = heatCells(rows);
  const out: TableRow[] = [];
  cells.forEach((row, d) => row.forEach((v, h) => v > 0 && out.push({ day: days[d]!, dayno: d + 1, hour: `${String(h).padStart(2, "0")}:00`, n: v })));
  return { key, title: "By weekday and hour", columns: [col("day", "Weekday", "text"), col("hour", "Hour (India time)", "text"), col("n", unit, "int")], rows: out };
}

export function funnelTable(key: string, title: string, steps: { label: string; value: number }[]): TableSpec {
  const base = steps[0]?.value ?? 0;
  return {
    key,
    title,
    columns: [col("stage", "Stage", "text"), col("n", "Count", "int"), col("share", "Share of first stage", "share")],
    rows: steps.map((s) => ({ stage: s.label, n: s.value, share: sharePermille(s.value, base) })),
  };
}

export function cohortTableSpec(key: string, who: string, rows: { cohort: string; size: number; cells: ({ active: number; permille: number } | null)[] }[]): TableSpec {
  const width = rows[0]?.cells.length ?? 0;
  return {
    key,
    title: "Retention by first-order month",
    columns: [col("cohort", "First order", "text"), col("size", who, "int"), ...Array.from({ length: width }, (_, o) => col(`m${o}`, `Month +${o} active`, "int"))],
    rows: rows.map((r) => ({ cohort: formatMonth(r.cohort), size: r.size, ...Object.fromEntries(r.cells.map((c, o) => [`m${o}`, c ? c.active : ""])) })),
  };
}

export const statusLabel = (raw: string) => {
  const s = raw.replaceAll("_", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};
