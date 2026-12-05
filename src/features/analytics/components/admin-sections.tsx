import { averagePaise, cohortMatrix, formatPermille, sharePermille } from "@/core/analytics";
import { formatINR } from "@/core/money";
import { ChartCard } from "@/components/charts/chart-card";
import { CohortTable } from "@/components/charts/cohort-table";
import { Funnel } from "@/components/charts/funnel";
import { Heatmap } from "@/components/charts/heatmap";
import { KpiTiles } from "@/components/charts/kpi-tiles";
import { RankBars } from "@/components/charts/rank-bars";
import { SegmentedBar } from "@/components/charts/segmented-bar";
import { TimeChart } from "@/components/charts/time-chart";
import { SERIES } from "@/components/charts/palette";
import type { AdminMain, AdminMisc, CohortData } from "../admin-queries";
import { adminCohortTables, adminMainTables, adminMiscTables, adminSplitPlan, applicationFunnel, typeLabel } from "../admin-view";
import { ADMIN_SPLIT_LABELS } from "../filters";
import { PAY_PLAN, STATUS_PLAN, axisTicks, compareLabel, heatCells, mixSegments, rankRows, stackSeries, trendSeries } from "../view";

type ExportHref = (table: string) => string;
const n = (v: number) => v.toLocaleString("en-IN");

export async function AdminMainSection({ data, exportHref }: { data: Promise<AdminMain>; exportHref: ExportHref }) {
  const main = await data;
  const t = main.total;
  const p = main.prevTotal;
  const tables = adminMainTables(main);
  const axis = axisTicks(main);
  const splitName = ADMIN_SPLIT_LABELS[main.split].toLowerCase();
  const plan = adminSplitPlan(main);
  const d = main.dims;

  if (t.rows === 0) {
    return (
      <div className="rounded-card border border-line bg-surface px-4 py-10 text-center">
        <p className="text-base font-semibold text-ink">No orders match these filters</p>
        <p className="mt-1 text-sm text-muted">Try a longer date range or remove a filter.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <KpiTiles
        compareLabel={compareLabel(main.period, main.previous)}
        items={[
          { label: "Sales", value: formatINR(t.valuePaise), current: t.valuePaise, previous: p?.valuePaise },
          { label: "Orders", value: n(t.n), current: t.n, previous: p?.n },
          { label: "Average order", value: formatINR(averagePaise(t.valuePaise, t.n)), current: averagePaise(t.valuePaise, t.n), previous: p ? averagePaise(p.valuePaise, p.n) : null },
          { label: "Active households", value: n(t.households), current: t.households, previous: p?.households },
          { label: "New households", value: n(t.newHouseholds), current: t.newHouseholds, previous: p?.newHouseholds, note: "First order in the last two years" },
          { label: "Vendors with sales", value: n(t.x.vendors ?? 0), current: t.x.vendors ?? 0, previous: p?.x.vendors },
          { label: "Completed", value: formatPermille(sharePermille(t.x.completed ?? 0, t.rows)), note: `${n(t.x.completed ?? 0)} of ${n(t.rows)} rows` },
          { label: "Cancelled or skipped", value: n(t.x.cancelled ?? 0), current: t.x.cancelled ?? 0, previous: p?.x.cancelled, upIsGood: false },
        ]}
      />

      <ChartCard id="an-sales" title="Sales over time" note="Delivered plan deliveries, and orders, bookings and enrolments that were placed and not cancelled." table={tables.trend} exportHref={exportHref}>
        <TimeChart labels={axis.labels} ticks={axis.ticks} series={trendSeries(main, "value", "Sales")} mode="area" format="inr" ariaLabel={`Sales per ${main.granularity}. Total ${formatINR(t.valuePaise)}.`} />
      </ChartCard>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ChartCard id="an-orders" title="Orders and households" note="Counted orders, and the households that placed them." table={tables.trend} exportHref={exportHref}>
          <TimeChart
            labels={axis.labels}
            ticks={axis.ticks}
            series={[
              { key: "orders", label: "Orders", color: SERIES[0], values: main.buckets.map((b) => b.n) },
              { key: "households", label: "Households", color: SERIES[1], values: main.buckets.map((b) => b.households) },
            ]}
            mode="line"
            format="count"
            ariaLabel={`Orders and active households per ${main.granularity}.`}
          />
        </ChartCard>
        <ChartCard id="an-split" title={`Sales by ${splitName}`} note="Change the split under Filters." table={tables.split} exportHref={exportHref}>
          <TimeChart labels={axis.labels} ticks={axis.ticks} series={stackSeries(main, plan, "value")} mode="stacked" format="inr" ariaLabel={`Sales per ${main.granularity}, stacked by ${splitName}.`} />
        </ChartCard>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ChartCard id="an-vendors" title="Top vendors" note="By sales in the period." table={tables.vendors} exportHref={exportHref}>
          <RankBars rows={rankRows(d.vendor ?? [], "value", 8)} format="inr" />
        </ChartCard>
        <ChartCard id="an-areas" title="Top areas" note="By the vendor's location. RUXs Store orders ship anywhere and are left out." table={tables.areas} exportHref={exportHref}>
          <RankBars rows={rankRows(d.area ?? [], "value", 8)} format="inr" />
        </ChartCard>
        <ChartCard id="an-types" title="Vendor types" note="By sales in the period." table={tables.types} exportHref={exportHref}>
          <RankBars rows={rankRows(d.type ?? [], "value", 10, typeLabel)} format="inr" />
        </ChartCard>
        <ChartCard id="an-categories" title="Categories" note="The category each vendor is listed under." table={tables.categories} exportHref={exportHref}>
          <RankBars rows={rankRows(d.category ?? [], "value", 8)} format="inr" />
        </ChartCard>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ChartCard id="an-pay" title="Payment methods" note="Share of sales. Plan deliveries go on the monthly bill; Kids bookings do not record a method." table={tables.payments} exportHref={exportHref}>
          <SegmentedBar segments={mixSegments(d.pay ?? [], PAY_PLAN, "value")} format="inr" ariaLabel="Share of sales by payment method" />
        </ChartCard>
        <ChartCard id="an-status" title="Status" note="Every row in the period, including cancelled and skipped ones." table={tables.statuses} exportHref={exportHref}>
          <SegmentedBar segments={mixSegments(d.status ?? [], STATUS_PLAN, "rows")} format="count" ariaLabel="Share of rows by status" />
        </ChartCard>
      </div>

      <ChartCard id="an-heat" title="When households order" note="Orders and bookings by the time they were placed, India time. Plan deliveries are scheduled, so they are not included." table={tables.hours} exportHref={exportHref}>
        <Heatmap cells={heatCells(d.heat ?? [])} unit="orders" ariaLabel="Orders by weekday and hour of day" />
      </ChartCard>
    </div>
  );
}

export async function AdminMiscSection({ data, exportHref }: { data: Promise<AdminMisc>; exportHref: ExportHref }) {
  const misc = await data;
  const tables = adminMiscTables(misc);
  const a = misc.applications;
  const stats = [
    { k: "Vendors added", v: n(misc.newVendors) },
    { k: "Household sign-ups", v: n(misc.newHouseholdAccounts) },
    { k: "Tickets opened", v: n(misc.tickets.opened) },
    { k: "Tickets resolved", v: n(misc.tickets.resolved) },
    { k: "Online payments received", v: `${n(misc.onlinePayments.paid)} · ${formatINR(misc.onlinePayments.paidPaise)}` },
    { k: "Online payments failed", v: n(misc.onlinePayments.failed) },
  ];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <ChartCard
        id="an-apps"
        title="Vendor applications"
        note={`Applications received in the period and how far they got. ${n(a.contacted)} contacted or further, ${n(a.rejected)} rejected. Not narrowed by the order filters.`}
        table={tables.applications}
        exportHref={exportHref}
      >
        <Funnel steps={applicationFunnel(misc)} empty="No vendor applications in this period." />
      </ChartCard>
      <section aria-labelledby="an-platform" className="rounded-card border border-line bg-surface">
        <div className="px-4 pt-4">
          <h2 id="an-platform" className="text-base font-semibold text-ink">
            Platform activity
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-muted">Counted in the period. Not narrowed by the order filters.</p>
        </div>
        <dl className="divide-y divide-line px-4 py-2 text-sm">
          {stats.map((s) => (
            <div key={s.k} className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-muted">{s.k}</dt>
              <dd className="font-semibold tabular-nums text-ink">{s.v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export async function AdminCohortSection({ data, exportHref }: { data: Promise<CohortData>; exportHref: ExportHref }) {
  const c = await data;
  const tables = adminCohortTables(c);
  return (
    <ChartCard
      id="an-cohorts"
      title="Do households come back?"
      note="Households grouped by the month of their first order, and the share that ordered again in each later month. Uses the last two years of orders and ignores the filters above."
      table={tables.cohorts}
      exportHref={exportHref}
    >
      <CohortTable rows={cohortMatrix(c.rows, c.lastMonth)} who="Households" />
    </ChartCard>
  );
}
