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
import type { CohortData } from "../admin-queries";
import type { EngineResult } from "../engine";
import { MERCHANT_SPLIT_LABELS } from "../filters";
import type { MerchantMain, MerchantMisc } from "../merchant-queries";
import { merchantCohortTables, merchantFunnel, merchantItemTables, merchantMainTables, merchantSplitPlan, weekdayRows, type MerchantFlavour } from "../merchant-view";
import { PAY_PLAN, STATUS_PLAN, axisTicks, compareLabel, heatCells, mixSegments, rankRows, stackSeries, trendSeries } from "../view";

type ExportHref = (table: string) => string;
const n = (v: number) => v.toLocaleString("en-IN");

export async function MerchantMainSection({ data, flavour, exportHref }: { data: Promise<MerchantMain>; flavour: MerchantFlavour; exportHref: ExportHref }) {
  const main = await data;
  const t = main.total;
  const p = main.prevTotal;
  const tables = merchantMainTables(main, flavour);
  const axis = axisTicks(main);
  const splitName = MERCHANT_SPLIT_LABELS[main.split].toLowerCase();
  const d = main.dims;
  const orders = flavour.orders;
  const ordersLower = orders.toLowerCase();
  const who = flavour.customers;
  const hasFunnel = (t.x.s1 ?? 0) > 0;
  const hasHeat = (d.heat ?? []).length > 0;

  if (t.rows === 0) {
    return (
      <div className="rounded-card border border-line bg-surface px-4 py-10 text-center">
        <p className="text-base font-semibold text-ink">Nothing in this period yet</p>
        <p className="mt-1 text-sm text-muted">
          {flavour.booking ? "Bookings show up here once clients book." : "Orders and deliveries show up here as they happen."} Try a longer date range or remove a filter.
        </p>
      </div>
    );
  }

  const salesNote = flavour.booking
    ? "Bookings that were confirmed or completed, at the price booked. Dated when the booking was made."
    : flavour.hasPlans
      ? "Delivered plan deliveries, and one-time orders that were placed and not cancelled or declined, at order-time prices."
      : "Orders that were placed and not cancelled or declined, at order-time prices.";

  return (
    <div className="space-y-6">
      <KpiTiles
        compareLabel={compareLabel(main.period, main.previous)}
        items={[
          { label: "Sales", value: formatINR(t.valuePaise), current: t.valuePaise, previous: p?.valuePaise },
          { label: flavour.hasPlans ? "Deliveries and orders" : orders, value: n(t.n), current: t.n, previous: p?.n },
          { label: flavour.booking ? "Average booking" : "Average order", value: formatINR(averagePaise(t.valuePaise, t.n)), current: averagePaise(t.valuePaise, t.n), previous: p ? averagePaise(p.valuePaise, p.n) : null },
          flavour.booking
            ? { label: "Completed", value: n(t.x.completed ?? 0), current: t.x.completed ?? 0, previous: p?.x.completed }
            : { label: "Units", value: n(t.units), current: t.units, previous: p?.units },
          { label: `Active ${who.toLowerCase()}`, value: n(t.households), current: t.households, previous: p?.households },
          { label: `New ${who.toLowerCase()}`, value: n(t.newHouseholds), current: t.newHouseholds, previous: p?.newHouseholds },
          { label: "Completion", value: formatPermille(sharePermille(t.x.completed ?? 0, t.rows)), note: `${n(t.x.completed ?? 0)} of ${n(t.rows)}` },
          {
            label: flavour.hasPlans ? "Cancelled or skipped" : flavour.booking ? "Cancelled or no-show" : "Cancelled or declined",
            value: n(t.x.cancelled ?? 0),
            current: t.x.cancelled ?? 0,
            previous: p?.x.cancelled,
            upIsGood: false,
          },
        ]}
      />

      <ChartCard id="man-sales" title="Sales over time" note={`${salesNote} Not the same as payments received.`} table={tables.trend} exportHref={exportHref}>
        <TimeChart labels={axis.labels} ticks={axis.ticks} series={trendSeries(main, "value", "Sales")} mode="area" format="inr" ariaLabel={`Sales per ${main.granularity}. Total ${formatINR(t.valuePaise)}.`} />
      </ChartCard>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ChartCard id="man-orders" title={`${orders} and ${who.toLowerCase()}`} note={`Counted ${ordersLower}, and the ${who.toLowerCase()} behind them.`} table={tables.trend} exportHref={exportHref}>
          <TimeChart
            labels={axis.labels}
            ticks={axis.ticks}
            series={[
              { key: "orders", label: orders, color: SERIES[0], values: main.buckets.map((b) => b.n) },
              { key: "customers", label: who, color: SERIES[1], values: main.buckets.map((b) => b.households) },
            ]}
            mode="line"
            format="count"
            ariaLabel={`${orders} and active ${who.toLowerCase()} per ${main.granularity}.`}
          />
        </ChartCard>
        <ChartCard id="man-split" title={`Sales by ${splitName}`} note="Change the split under Filters." table={tables.split} exportHref={exportHref}>
          <TimeChart labels={axis.labels} ticks={axis.ticks} series={stackSeries(main, merchantSplitPlan(main.split), "value")} mode="stacked" format="inr" ariaLabel={`Sales per ${main.granularity}, stacked by ${splitName}.`} />
        </ChartCard>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ChartCard id="man-customers" title={`Top ${who.toLowerCase()}`} note="By sales in the period." table={tables.customers} exportHref={exportHref}>
          <RankBars rows={rankRows(d.customer ?? [], "value", 8, undefined, ordersLower)} format="inr" />
        </ChartCard>
        <ChartCard id="man-weekdays" title="Sales by weekday" note={flavour.hasPlans ? "Plan deliveries by service day, one-time orders by the day they were placed." : `By the day the ${flavour.booking ? "booking was made" : "order was placed"}.`} table={tables.weekdays} exportHref={exportHref}>
          <RankBars rows={weekdayRows(d.weekday ?? [])} format="inr" />
        </ChartCard>
        <ChartCard id="man-pay" title="Payment methods" note="Share of sales." table={tables.payments} exportHref={exportHref}>
          <SegmentedBar segments={mixSegments(d.pay ?? [], PAY_PLAN, "value")} format="inr" ariaLabel="Share of sales by payment method" />
        </ChartCard>
        <ChartCard id="man-status" title="Status" note={`Every ${flavour.booking ? "booking" : "delivery and order"} in the period, including cancelled ones.`} table={tables.statuses} exportHref={exportHref}>
          <SegmentedBar segments={mixSegments(d.status ?? [], STATUS_PLAN, "rows")} format="count" ariaLabel="Share by status" />
        </ChartCard>
        {hasFunnel && (
          <ChartCard
            id="man-funnel"
            title={flavour.booking ? "From request to session" : "From order to doorstep"}
            note={flavour.booking ? "Bookings made in the period and how far they have got. Workshop seats stop at confirmed." : "One-time orders placed in the period and how far they have got. Plan deliveries are not part of this."}
            table={tables.funnel}
            exportHref={exportHref}
          >
            <Funnel steps={merchantFunnel(main, flavour)} />
          </ChartCard>
        )}
      </div>

      {hasHeat && (
        <ChartCard id="man-heat" title={`When ${who.toLowerCase()} ${flavour.booking ? "book" : "order"}`} note={`${flavour.booking ? "Bookings" : "One-time orders"} by the time they were placed, India time.`} table={tables.hours} exportHref={exportHref}>
          <Heatmap cells={heatCells(d.heat ?? [])} unit={ordersLower} ariaLabel={`${orders} by weekday and hour of day`} />
        </ChartCard>
      )}
    </div>
  );
}

export async function MerchantItemsSection({ data, flavour, exportHref }: { data: Promise<EngineResult>; flavour: MerchantFlavour; exportHref: ExportHref }) {
  const items = await data;
  if (items.total.rows === 0) return null;
  const tables = merchantItemTables(items, flavour);
  return (
    <ChartCard
      id="man-items"
      title={`Best sellers: ${flavour.items.toLowerCase()}`}
      note={flavour.booking ? "Sales by service or workshop." : "Sales by item, at the price each order was placed at. Order lines exclude delivery fees and discounts."}
      table={tables.items}
      exportHref={exportHref}
    >
      <RankBars rows={rankRows(items.dims.item ?? [], "value", 10, undefined, flavour.booking ? "bookings" : "lines")} format="inr" />
    </ChartCard>
  );
}

export async function MerchantMiscSection({ data, flavour }: { data: Promise<MerchantMisc>; flavour: MerchantFlavour }) {
  const m = await data;
  const avgTenths = m.reviews.count ? Math.round((m.reviews.ratingSum * 10) / m.reviews.count) : 0;
  const stats = [
    ...(flavour.hasPlans
      ? [
          { k: "Plans active today", v: n(m.plans.activeNow) },
          { k: "Plans started", v: n(m.plans.started) },
          { k: "Plans ended", v: n(m.plans.ended) },
          { k: "Days skipped in time", v: n(m.dayChanges.skips) },
          { k: "Late skips", v: n(m.dayChanges.lateSkips) },
          { k: "Extra-quantity days", v: n(m.dayChanges.extras) },
          { k: "Charged to bills", v: formatINR(m.ledger.chargedPaise) },
          { k: "Payments recorded on bills", v: formatINR(m.ledger.collectedPaise) },
        ]
      : []),
    { k: "Online payments received", v: formatINR(m.onlinePaidPaise) },
    { k: "Reviews received", v: m.reviews.count ? `${n(m.reviews.count)} · average ${Math.floor(avgTenths / 10)}.${avgTenths % 10} of 5` : "0" },
  ];
  return (
    <section aria-labelledby="man-misc" className="rounded-card border border-line bg-surface">
      <div className="px-4 pt-4">
        <h2 id="man-misc" className="text-base font-semibold text-ink">
          {flavour.hasPlans ? "Plans, billing and reviews" : "Payments and reviews"}
        </h2>
        <p className="mt-0.5 text-xs leading-5 text-muted">In the period, except where it says today. Not narrowed by the filters above.</p>
      </div>
      <dl className="grid gap-x-8 px-4 py-2 text-sm sm:grid-cols-2">
        {stats.map((s) => (
          <div key={s.k} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-0">
            <dt className="text-muted">{s.k}</dt>
            <dd className="text-right font-semibold tabular-nums text-ink">{s.v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export async function MerchantCohortSection({ data, flavour, exportHref }: { data: Promise<CohortData>; flavour: MerchantFlavour; exportHref: ExportHref }) {
  const c = await data;
  const tables = merchantCohortTables(c, flavour);
  return (
    <ChartCard
      id="man-cohorts"
      title={`Do ${flavour.customers.toLowerCase()} come back?`}
      note={`${flavour.customers} grouped by the month of their first ${flavour.booking ? "booking" : "order"} with you, and the share that came back in each later month. Uses the last two years and ignores the filters above.`}
      table={tables.cohorts}
      exportHref={exportHref}
    >
      <CohortTable rows={cohortMatrix(c.rows, c.lastMonth)} who={flavour.customers} />
    </ChartCard>
  );
}
