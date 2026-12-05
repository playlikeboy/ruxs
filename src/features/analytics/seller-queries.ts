import "server-only";

import { sql, type SQL } from "drizzle-orm";
import type { Period } from "@/core/analytics";
import { getDb } from "@/db";
import { requireSeller } from "@/features/store/seller-auth";
import { inIstRange, istClock, istDay, runCohorts, runFacts, type Dim, type EngineResult } from "./engine";
import type { CohortData } from "./admin-queries";
import { AGE_BAND_RANGE, sellerItemFilterActive, type SellerFilters, type SellerSplit } from "./filters";

/**
 * RUXs Store analytics for /seller-portal/analytics. Every function starts
 * with requireSeller(). Orders are dated by when they were created (India
 * time). Sales count booked orders, the same rule as the dashboard: placed,
 * packed, out for delivery or delivered. With a product filter on (category,
 * product, collection or age), sales are the matching lines only.
 */

const BOOKED = sql`('placed', 'packed', 'out_for_delivery', 'delivered')`;

/** Conditions on one order line (alias `i`) and its product (alias `p`). */
function itemConditions(f: SellerFilters): SQL[] {
  const w: SQL[] = [];
  if (f.product) w.push(sql`p.slug = ${f.product}`);
  if (f.cat) w.push(sql`p.category_id = ${f.cat}`);
  if (f.collection) w.push(sql`exists (select 1 from store_collection_products cp join store_collections col on col.id = cp.collection_id where cp.product_id = p.id and col.slug = ${f.collection})`);
  if (f.age) {
    const [lo, hi] = AGE_BAND_RANGE[f.age];
    // A product fits a band when its age range overlaps it; no upper age means "and up".
    w.push(sql`p.age_min <= ${hi} and coalesce(p.age_max, 99) >= ${lo}`);
  }
  return w;
}

/** Conditions on the order itself (alias `o`). */
function orderConditions(f: SellerFilters): SQL[] {
  const w: SQL[] = [];
  if (f.pay) w.push(sql`o.payment_mode = ${f.pay}`);
  if (f.status) w.push(sql`o.status = ${f.status}`);
  if (f.state) w.push(sql`o.ship_state = ${f.state}`);
  if (f.zone) w.push(f.zone === "none" ? sql`o.zone_name is null` : sql`o.zone_name = ${f.zone}`);
  if (f.coupon === "yes") w.push(sql`o.coupon_code is not null`);
  if (f.coupon === "no") w.push(sql`o.coupon_code is null`);
  return w;
}

const and = (parts: SQL[]) => (parts.length ? sql.join(parts, sql` and `) : sql`true`);

/** One row per order. `amount` is the order total, or the matching lines when a product filter is on. */
function orderFacts(f: SellerFilters) {
  const itemFilter = sellerItemFilterActive(f);
  const lines = sql`
    select coalesce(sum(i.line_total_paise), 0)::bigint as line_paise, coalesce(sum(i.qty), 0)::int as line_qty, count(*)::int as line_count
    from store_order_items i
    left join store_products p on p.id = i.product_id
    where i.order_id = o.id and ${and(itemConditions(f))}
  `;
  return (range: Period): SQL => sql`
    select ${istDay(sql`o.created_at`)} as d, ${istClock(sql`o.created_at`)} as ts,
      o.status in ${BOOKED} as counted,
      ${itemFilter ? sql`it.line_paise` : sql`o.total_paise::bigint`} as amount,
      it.line_qty as qty, o.user_id as hh,
      o.status, o.payment_mode as method, o.payment_status,
      coalesce(nullif(o.ship_state, ''), 'Not recorded') as state,
      coalesce(o.zone_name, 'No zone') as zone,
      o.coupon_code, o.discount_paise, o.delivery_fee_paise, o.subtotal_paise,
      o.placed_at, o.shipped_at, o.delivered_at, o.returned_at
    from store_orders o
    cross join lateral (${lines}) it
    where ${inIstRange(sql`o.created_at`, range)} and ${and(orderConditions(f))}
      ${itemFilter ? sql`and it.line_count > 0` : sql``}
  `;
}

/** History ignores the filters: a household is "new" on its first booked store order of any kind. */
const sellerHistory = (range: Period): SQL => sql`
  select o.user_id as hh, ${istDay(sql`o.created_at`)} as d, o.status in ${BOOKED} as counted
  from store_orders o
  where ${inIstRange(sql`o.created_at`, range)}
`;

const SPLIT_DIM: Record<SellerSplit, Dim> = {
  pay: { key: "pay", k: sql`b.method` },
  status: { key: "status", k: sql`b.status` },
  zone: { key: "zone", k: sql`b.zone` },
  coupon: { key: "couponuse", k: sql`case when b.coupon_code is null then 'no' else 'yes' end` },
};

const ORDER_DIMS: Dim[] = [
  SPLIT_DIM.pay,
  SPLIT_DIM.status,
  SPLIT_DIM.zone,
  SPLIT_DIM.coupon,
  { key: "paystatus", k: sql`b.payment_status` },
  { key: "state", k: sql`b.state` },
  { key: "coupon", k: sql`b.coupon_code` },
  { key: "heat", k: sql`extract(isodow from b.ts)::int::text || '|' || extract(hour from b.ts)::int::text` },
];

export interface SellerMain extends EngineResult {
  split: SellerSplit;
  itemFilter: boolean;
}

/** Order-level totals, time buckets, funnel counts and breakdowns, in one query. */
export async function getSellerAnalyticsMain(f: SellerFilters): Promise<SellerMain> {
  await requireSeller();
  const result = await runFacts(getDb(), {
    period: f.period,
    previous: f.previous,
    granularity: f.granularity,
    facts: orderFacts(f),
    history: sellerHistory,
    where: [],
    dims: ORDER_DIMS,
    stack: SPLIT_DIM[f.split],
    extras: {
      discount: sql`sum(b.discount_paise) filter (where b.counted)`,
      delivery_fee: sql`sum(b.delivery_fee_paise) filter (where b.counted)`,
      cancelled: sql`count(*) filter (where b.status = 'cancelled')`,
      coupon_orders: sql`count(*) filter (where b.counted and b.coupon_code is not null)`,
      f_placed: sql`count(*) filter (where b.placed_at is not null)`,
      f_paid: sql`count(*) filter (where b.placed_at is not null and b.payment_status in ('paid', 'refund_due', 'refunded'))`,
      f_shipped: sql`count(*) filter (where b.shipped_at is not null)`,
      f_delivered: sql`count(*) filter (where b.delivered_at is not null)`,
      f_returned: sql`count(*) filter (where b.returned_at is not null or b.status = 'returned')`,
    },
  });
  return { ...result, split: f.split, itemFilter: sellerItemFilterActive(f) };
}

/** Line-level breakdowns: products, categories and age bands. Booked orders only count towards units and sales. */
export async function getSellerAnalyticsItems(f: SellerFilters): Promise<EngineResult> {
  await requireSeller();
  const facts = (range: Period): SQL => sql`
    select ${istDay(sql`o.created_at`)} as d, null::timestamp as ts,
      o.status in ${BOOKED} as counted, i.line_total_paise::bigint as amount, i.qty, o.user_id as hh,
      coalesce(p.slug, i.product_id, 'removed') as product_key, i.name as product_name,
      coalesce(p.category_id, 'none') as category_id, coalesce(c.name, 'No category') as category_name,
      case
        when p.id is null then 'Not recorded'
        when p.age_min <= 2 then '0 to 2 years'
        when p.age_min <= 5 then '3 to 5 years'
        when p.age_min <= 8 then '6 to 8 years'
        when p.age_min <= 12 then '9 to 12 years'
        else '13 years and up'
      end as age_band
    from store_order_items i
    join store_orders o on o.id = i.order_id
    left join store_products p on p.id = i.product_id
    left join store_categories c on c.id = p.category_id
    where ${inIstRange(sql`o.created_at`, range)} and ${and(orderConditions(f))} and ${and(itemConditions(f))}
  `;
  return runFacts(getDb(), {
    period: f.period,
    previous: null,
    granularity: f.granularity,
    facts,
    history: sellerHistory,
    where: [],
    dims: [
      { key: "product", k: sql`b.product_key`, l: sql`b.product_name` },
      { key: "category", k: sql`b.category_id`, l: sql`b.category_name` },
      { key: "age", k: sql`b.age_band` },
    ],
    noSeries: true,
  });
}

export interface SellerOptions {
  categories: { id: string; name: string }[];
  products: { slug: string; name: string }[];
  collections: { slug: string; title: string }[];
  states: string[];
  zones: string[];
}

export async function getSellerAnalyticsOptions(): Promise<SellerOptions> {
  await requireSeller();
  const res = await getDb().execute(sql`
    select
      (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name) order by c.sort, c.name), '[]'::json) from store_categories c) as categories,
      (select coalesce(json_agg(json_build_object('slug', p.slug, 'name', p.name) order by p.name), '[]'::json) from store_products p) as products,
      (select coalesce(json_agg(json_build_object('slug', c.slug, 'title', c.title) order by c.sort, c.title), '[]'::json) from store_collections c) as collections,
      (select coalesce(json_agg(x.s order by x.s), '[]'::json) from (select distinct ship_state as s from store_orders where coalesce(ship_state, '') <> '') x) as states,
      (select coalesce(json_agg(z.name order by z.sort, z.name), '[]'::json) from store_shipping_zones z) as zones
  `);
  return res.rows[0] as unknown as SellerOptions;
}

export interface SellerMisc {
  returns: { status: string; n: number }[];
  reviews: { count: number; ratingSum: number; byRating: { rating: number; n: number }[] };
  payments: { paid: number; failed: number; refunded: number };
}

/** Returns, reviews and payment attempts created in the period. Not narrowed by the order filters. */
export async function getSellerAnalyticsMisc(f: SellerFilters): Promise<SellerMisc> {
  await requireSeller();
  const p = f.period;
  const res = await getDb().execute(sql`
    select
      (select coalesce(json_agg(json_build_object('status', x.status, 'n', x.n)), '[]'::json)
         from (select status, count(*)::int as n from store_return_requests where ${inIstRange(sql`created_at`, p)} group by status) x) as returns,
      (select coalesce(json_agg(json_build_object('rating', x.rating, 'n', x.n)), '[]'::json)
         from (select rating, count(*)::int as n from store_product_reviews where ${inIstRange(sql`created_at`, p)} group by rating) x) as ratings,
      (select count(*)::int from store_payments where status = 'paid' and ${inIstRange(sql`created_at`, p)}) as pay_paid,
      (select count(*)::int from store_payments where status = 'failed' and ${inIstRange(sql`created_at`, p)}) as pay_failed,
      (select count(*)::int from store_payments where refunded_at is not null and ${inIstRange(sql`refunded_at`, p)}) as pay_refunded
  `);
  const r = res.rows[0] as {
    returns: { status: string; n: number }[];
    ratings: { rating: number; n: number }[];
    pay_paid: number;
    pay_failed: number;
    pay_refunded: number;
  };
  return {
    returns: r.returns,
    reviews: {
      count: r.ratings.reduce((n, x) => n + x.n, 0),
      ratingSum: r.ratings.reduce((n, x) => n + x.n * x.rating, 0),
      byRating: r.ratings,
    },
    payments: { paid: Number(r.pay_paid), failed: Number(r.pay_failed), refunded: Number(r.pay_refunded) },
  };
}

/** Store customers by the month of their first booked order. Ignores the filters. */
export async function getSellerAnalyticsCohorts(f: SellerFilters): Promise<CohortData> {
  await requireSeller();
  return runCohorts(getDb(), sellerHistory, f.period.to);
}
