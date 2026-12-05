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
import { SELLER_SPLIT_LABELS } from "../filters";
import type { SellerMain, SellerMisc } from "../seller-queries";
import { STORE_STATUS_PLAN, sellerCohortTables, sellerFunnel, sellerItemTables, sellerMainTables, sellerSplitPlan } from "../seller-view";
import { PAY_PLAN, axisTicks, compareLabel, heatCells, mixSegments, rankRows, stackSeries, trendSeries } from "../view";

type ExportHref = (table: string) => string;
const n = (v: number) => v.toLocaleString("en-IN");

export async function SellerMainSection({ data, exportHref }: { data: Promise<SellerMain>; exportHref: ExportHref }) {
  const main = await data;
  const t = main.total;
  const p = main.prevTotal;
  const tables = sellerMainTables(main);
  const axis = axisTicks(main);
  const splitName = SELLER_SPLIT_LABELS[main.split].toLowerCase();
  const d = main.dims;
  const salesLabel = main.itemFilter ? "Item sales" : "Sales";

  if (t.rows === 0) {
    return (
      <div className="rounded-card border border-line bg-surface px-4 py-10 text-center">
        <p className="text-base font-semibold text-ink">No store orders match these filters</p>
        <p className="mt-1 text-sm text-muted">Try a longer date range or remove a filter.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <KpiTiles
        compareLabel={compareLabel(main.period, main.previous)}
        items={[
          { label: salesLabel, value: formatINR(t.valuePaise), current: t.valuePaise, previous: p?.valuePaise, note: main.itemFilter ? "Matching lines only" : undefined },
          { label: "Booked orders", value: n(t.n), current: t.n, previous: p?.n },
          { label: "Average order", value: formatINR(averagePaise(t.valuePaise, t.n)), current: averagePaise(t.valuePaise, t.n), previous: p ? averagePaise(p.valuePaise, p.n) : null },
          { label: "Units sold", value: n(t.units), current: t.units, previous: p?.units },
          { label: "Customers", value: n(t.households), current: t.households, previous: p?.households },
          { label: "New customers", value: n(t.newHouseholds), current: t.newHouseholds, previous: p?.newHouseholds },
          { label: "Coupon discounts", value: formatINR(t.x.discount ?? 0), note: `${n(t.x.coupon_orders ?? 0)} orders used a coupon` },
          { label: "Cancelled", value: n(t.x.cancelled ?? 0), current: t.x.cancelled ?? 0, previous: p?.x.cancelled, upIsGood: false, note: `${formatPermille(sharePermille(t.x.cancelled ?? 0, t.rows))} of all orders` },
        ]}
      />

      <ChartCard
        id="san-sales"
        title={`${salesLabel} over time`}
        note={main.itemFilter ? "Booked orders, counting only the lines that match the product filters." : "Booked orders: placed, packed, out for delivery or delivered. Dated when the order was created."}
        table={tables.trend}
        exportHref={exportHref}
      >
        <TimeChart labels={axis.labels} ticks={axis.ticks} series={trendSeries(main, "value", salesLabel)} mode="area" format="inr" ariaLabel={`${salesLabel} per ${main.granularity}. Total ${formatINR(t.valuePaise)}.`} />
      </ChartCard>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ChartCard id="san-orders" title="Orders and customers" note="Booked orders, and the customers who placed them." table={tables.trend} exportHref={exportHref}>
          <TimeChart
            labels={axis.labels}
            ticks={axis.ticks}
            series={[
              { key: "orders", label: "Orders", color: SERIES[0], values: main.buckets.map((b) => b.n) },
              { key: "customers", label: "Customers", color: SERIES[1], values: main.buckets.map((b) => b.households) },
            ]}
            mode="line"
            format="count"
            ariaLabel={`Booked orders and customers per ${main.granularity}.`}
          />
        </ChartCard>
        <ChartCard id="san-split" title={`Sales by ${splitName}`} note="Change the split under Filters." table={tables.split} exportHref={exportHref}>
          <TimeChart labels={axis.labels} ticks={axis.ticks} series={stackSeries(main, sellerSplitPlan(main), "value")} mode="stacked" format="inr" ariaLabel={`Sales per ${main.granularity}, stacked by ${splitName}.`} />
        </ChartCard>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ChartCard
          id="san-funnel"
          title="Order funnel"
          note="Orders created in the period and the stages they have reached so far. Recent orders are still moving."
          table={tables.funnel}
          exportHref={exportHref}
        >
          <Funnel steps={sellerFunnel(main)} />
        </ChartCard>
        <ChartCard id="san-status" title="Order status" note="Every order created in the period." table={tables.statuses} exportHref={exportHref}>
          <SegmentedBar segments={mixSegments(d.status ?? [], STORE_STATUS_PLAN, "rows")} format="count" ariaLabel="Share of orders by status" />
        </ChartCard>
        <ChartCard id="san-pay" title="Online and cash on delivery" note="Share of sales." table={tables.payments} exportHref={exportHref}>
          <SegmentedBar segments={mixSegments(d.pay ?? [], PAY_PLAN, "value")} format="inr" ariaLabel="Share of sales by payment method" />
        </ChartCard>
        <ChartCard id="san-states" title="Top states" note="By the shipping address." table={tables.states} exportHref={exportHref}>
          <RankBars rows={rankRows(d.state ?? [], "value", 8)} format="inr" />
        </ChartCard>
        <ChartCard id="san-zones" title="Shipping zones" note="The zone saved on the order at checkout." table={tables.zones} exportHref={exportHref}>
          <RankBars rows={rankRows(d.zone ?? [], "value", 8)} format="inr" />
        </ChartCard>
        <ChartCard id="san-coupons" title="Coupons" note="Sales from booked orders that used each code." table={tables.coupons} exportHref={exportHref}>
          <RankBars rows={rankRows(d.coupon ?? [], "value", 8)} format="inr" empty="No coupon was used in this period." />
        </ChartCard>
      </div>

      <ChartCard id="san-heat" title="When customers order" note="Orders by the time they were created, India time." table={tables.hours} exportHref={exportHref}>
        <Heatmap cells={heatCells(d.heat ?? [])} unit="orders" ariaLabel="Store orders by weekday and hour of day" />
      </ChartCard>
    </div>
  );
}

export async function SellerItemsSection({ data, exportHref }: { data: Promise<EngineResult>; exportHref: ExportHref }) {
  const items = await data;
  if (items.total.rows === 0) return null;
  const tables = sellerItemTables(items);
  const d = items.dims;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <ChartCard id="san-products" title="Top products" note="Line sales from booked orders, before delivery fees and coupons." table={tables.products} exportHref={exportHref} className="lg:col-span-2">
        <RankBars rows={rankRows(d.product ?? [], "value", 10, undefined, "lines")} format="inr" />
      </ChartCard>
      <ChartCard id="san-cats" title="Product categories" note="Line sales from booked orders." table={tables.categories} exportHref={exportHref}>
        <RankBars rows={rankRows(d.category ?? [], "value", 8, undefined, "lines")} format="inr" />
      </ChartCard>
      <ChartCard id="san-ages" title="Age bands" note="By the youngest age each product is made for." table={tables.ages} exportHref={exportHref}>
        <RankBars rows={rankRows(d.age ?? [], "value", 6, undefined, "lines")} format="inr" />
      </ChartCard>
    </div>
  );
}

const RETURN_TEXT: Record<string, string> = { requested: "Requested", approved: "Approved", received: "Received back", refunded: "Refunded", rejected: "Rejected" };

export async function SellerMiscSection({ data, booked }: { data: Promise<SellerMisc>; booked: Promise<SellerMain> }) {
  const misc = await data;
  const main = await booked;
  const returnsTotal = misc.returns.reduce((s, r) => s + r.n, 0);
  const avgTenths = misc.reviews.count ? Math.round((misc.reviews.ratingSum * 10) / misc.reviews.count) : 0;
  const stats = [
    { k: "Return requests", v: n(returnsTotal), note: main.total.x.f_delivered ? `${formatPermille(sharePermille(returnsTotal, main.total.x.f_delivered))} of delivered orders` : undefined },
    ...Object.keys(RETURN_TEXT).map((s) => ({ k: `Returns: ${RETURN_TEXT[s]!.toLowerCase()}`, v: n(misc.returns.find((r) => r.status === s)?.n ?? 0), note: undefined })),
    { k: "Reviews received", v: n(misc.reviews.count), note: misc.reviews.count ? `Average ${Math.floor(avgTenths / 10)}.${avgTenths % 10} of 5` : undefined },
    { k: "Online payments received", v: n(misc.payments.paid), note: undefined },
    { k: "Online payments failed", v: n(misc.payments.failed), note: undefined },
    { k: "Refunds sent", v: n(misc.payments.refunded), note: undefined },
  ];
  const ratings = [5, 4, 3, 2, 1].map((r) => ({ key: String(r), label: `${r} star${r === 1 ? "" : "s"}`, value: misc.reviews.byRating.find((x) => x.rating === r)?.n ?? 0 }));
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section aria-labelledby="san-after" className="rounded-card border border-line bg-surface">
        <div className="px-4 pt-4">
          <h2 id="san-after" className="text-base font-semibold text-ink">
            Returns, reviews and payments
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-muted">Created in the period. Not narrowed by the order filters.</p>
        </div>
        <dl className="divide-y divide-line px-4 py-2 text-sm">
          {stats.map((s) => (
            <div key={s.k} className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-muted">{s.k}</dt>
              <dd className="text-right tabular-nums text-ink">
                <span className="font-semibold">{s.v}</span>
                {s.note && <span className="block text-xs text-muted">{s.note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <ChartCard id="san-ratings" title="Review ratings" note="Reviews written in the period, any status.">
        <RankBars rows={ratings} format="count" empty="No reviews in this period." />
      </ChartCard>
    </div>
  );
}

export async function SellerCohortSection({ data, exportHref }: { data: Promise<CohortData>; exportHref: ExportHref }) {
  const c = await data;
  const tables = sellerCohortTables(c);
  return (
    <ChartCard
      id="san-cohorts"
      title="Do customers come back?"
      note="Customers grouped by the month of their first booked order, and the share that ordered again in each later month. Uses the last two years of orders and ignores the filters above."
      table={tables.cohorts}
      exportHref={exportHref}
    >
      <CohortTable rows={cohortMatrix(c.rows, c.lastMonth)} who="Customers" />
    </ChartCard>
  );
}
