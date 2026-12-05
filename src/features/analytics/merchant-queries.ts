import "server-only";

import { sql, type SQL } from "drizzle-orm";
import type { Period } from "@/core/analytics";
import { todayIST } from "@/core/time";
import { getDb } from "@/db";
import { requireVendorAccess } from "@/lib/auth/session";
import { inIstRange, istClock, istDay, runCohorts, runFacts, type Dim, type EngineResult } from "./engine";
import type { CohortData } from "./admin-queries";
import type { MerchantFilters, MerchantSplit } from "./filters";

/**
 * One vendor's analytics for /merchant-panel/[vendor]/analytics. Every
 * function takes the URL slug, resolves it through requireVendorAccess() and
 * scopes every table by the vendorId that guard returns. Nothing here reads a
 * vendor id from anywhere else.
 *
 * A vendor's events, whichever its type has:
 *   plan      plan deliveries (orders), dated by service date
 *   order     one-time app orders (shop_orders), dated when placed
 *   booking   service or Kids Zone session bookings, dated when booked
 *   workshop  Kids Zone workshop enrolments, dated when enrolled
 */

const ROLES = ["owner", "staff"] as const;
const SHOP_BOOKED = sql`('placed', 'accepted', 'out_for_delivery', 'delivered')`;

/** One row per order, delivery, booking or enrolment. `stage` is how far a non-plan row got: 1 asked, 2 accepted, 3 done. */
function orderEvents(vendorId: string, item: string | undefined) {
  const lines = sql`
    select coalesce(sum(i.line_total_paise), 0)::bigint as line_paise, coalesce(sum(i.qty), 0)::int as line_qty, count(*)::int as line_count
    from shop_order_items i
    where i.order_id = s.id ${item ? sql`and i.product_id = ${item}` : sql``}
  `;
  return (range: Period): SQL => sql`
    select 'plan'::text as kind, o.service_date as d, null::timestamp as ts, o.status,
      case o.status when 'delivered' then 'completed' when 'confirmed' then 'open' else 'cancelled' end as sgroup,
      (o.status = 'delivered') as counted, 'monthly_bill'::text as method,
      (o.unit_price_paise::bigint * o.qty) as amount, o.qty, o.customer_id as hh, c.name as hh_name, null::int as stage
    from orders o
    join customers c on c.id = o.customer_id
    where o.vendor_id = ${vendorId} and o.service_date between ${range.from}::date and ${range.to}::date
      ${item ? sql`and o.product_id = ${item}` : sql``}
    union all
    select 'order', ${istDay(sql`s.created_at`)}, ${istClock(sql`s.created_at`)}, s.status,
      case when s.status = 'delivered' then 'completed' when s.status in ('cancelled', 'rejected') then 'cancelled' else 'open' end,
      s.status in ${SHOP_BOOKED}, s.payment_mode,
      ${item ? sql`it.line_paise` : sql`s.total_paise::bigint`}, it.line_qty, s.customer_id, c.name,
      case when s.status = 'delivered' then 3 when s.accepted_at is not null or s.status in ('accepted', 'out_for_delivery') then 2 else 1 end
    from shop_orders s
    join customers c on c.id = s.customer_id
    cross join lateral (${lines}) it
    where s.vendor_id = ${vendorId} and ${inIstRange(sql`s.created_at`, range)}
      ${item ? sql`and it.line_count > 0` : sql``}
    union all
    select 'booking', ${istDay(sql`b.created_at`)}, ${istClock(sql`b.created_at`)}, b.status,
      case when b.status = 'done' then 'completed' when b.status in ('cancelled', 'no_show') then 'cancelled' else 'open' end,
      b.status in ('confirmed', 'done'), b.payment_mode, b.price_paise::bigint, 1, b.customer_id, c.name,
      case when b.status = 'done' then 3 when b.status in ('confirmed', 'no_show') then 2 else 1 end
    from bookings b
    join customers c on c.id = b.customer_id
    where b.vendor_id = ${vendorId} and ${inIstRange(sql`b.created_at`, range)}
      ${item ? sql`and b.service_id = ${item}` : sql``}
    union all
    select 'booking', ${istDay(sql`k.created_at`)}, ${istClock(sql`k.created_at`)}, k.booking_status,
      case when k.booking_status = 'completed' then 'completed' when k.booking_status = 'cancelled' then 'cancelled' else 'open' end,
      k.booking_status in ('confirmed', 'completed'),
      case when k.payment_status = 'pass_redeemed' then 'kids_pass' else 'kids_booking' end,
      (k.price_snapshot_paise::bigint + k.material_fee_snapshot_paise), 1, 'u:' || k.guardian_user_id, coalesce(g.name, 'Guardian'),
      case when k.booking_status = 'completed' then 3 when k.booking_status = 'confirmed' then 2 else 1 end
    from kids_service_bookings k
    left join consumers g on g.user_id = k.guardian_user_id
    where k.vendor_id = ${vendorId} and ${inIstRange(sql`k.created_at`, range)}
      ${item ? sql`and k.service_id = ${item}` : sql``}
    union all
    select 'workshop', ${istDay(sql`e.created_at`)}, ${istClock(sql`e.created_at`)}, e.status,
      case when e.status = 'confirmed' then 'completed' when e.status = 'cancelled' then 'cancelled' else 'open' end,
      e.status = 'confirmed',
      case when e.payment_status = 'pass_redeemed' then 'kids_pass' else 'kids_booking' end,
      e.price_snapshot_paise::bigint, 1, 'u:' || e.guardian_user_id, coalesce(g.name, 'Guardian'),
      case when e.status = 'confirmed' then 2 else 1 end
    from kids_workshop_enrollments e
    join kids_workshops w on w.id = e.workshop_id
    left join consumers g on g.user_id = e.guardian_user_id
    where w.vendor_id = ${vendorId} and ${inIstRange(sql`e.created_at`, range)}
      ${item ? sql`and e.workshop_id = ${item}` : sql``}
  `;
}

/** One row per thing sold: a plan delivery, an order line, a booked service or a workshop seat. */
function itemEvents(vendorId: string, item: string | undefined) {
  const only = (col: SQL) => (item ? sql`and ${col} = ${item}` : sql``);
  return (range: Period): SQL => sql`
    select 'plan'::text as kind, o.service_date as d, null::timestamp as ts,
      case o.status when 'delivered' then 'completed' when 'confirmed' then 'open' else 'cancelled' end as sgroup,
      (o.status = 'delivered') as counted, 'monthly_bill'::text as method,
      (o.unit_price_paise::bigint * o.qty) as amount, o.qty, o.customer_id as hh, o.product_id as item_id, p.name as item_name
    from orders o
    join products p on p.id = o.product_id
    where o.vendor_id = ${vendorId} and o.service_date between ${range.from}::date and ${range.to}::date ${only(sql`o.product_id`)}
    union all
    select 'order', ${istDay(sql`s.created_at`)}, null::timestamp,
      case when s.status = 'delivered' then 'completed' when s.status in ('cancelled', 'rejected') then 'cancelled' else 'open' end,
      s.status in ${SHOP_BOOKED}, s.payment_mode, i.line_total_paise::bigint, i.qty, s.customer_id, i.product_id, i.name
    from shop_order_items i
    join shop_orders s on s.id = i.order_id
    where s.vendor_id = ${vendorId} and ${inIstRange(sql`s.created_at`, range)} ${only(sql`i.product_id`)}
    union all
    select 'booking', ${istDay(sql`b.created_at`)}, null::timestamp,
      case when b.status = 'done' then 'completed' when b.status in ('cancelled', 'no_show') then 'cancelled' else 'open' end,
      b.status in ('confirmed', 'done'), b.payment_mode, b.price_paise::bigint, 1, b.customer_id, b.service_id, sv.name
    from bookings b
    join services sv on sv.id = b.service_id
    where b.vendor_id = ${vendorId} and ${inIstRange(sql`b.created_at`, range)} ${only(sql`b.service_id`)}
    union all
    select 'booking', ${istDay(sql`k.created_at`)}, null::timestamp,
      case when k.booking_status = 'completed' then 'completed' when k.booking_status = 'cancelled' then 'cancelled' else 'open' end,
      k.booking_status in ('confirmed', 'completed'),
      case when k.payment_status = 'pass_redeemed' then 'kids_pass' else 'kids_booking' end,
      (k.price_snapshot_paise::bigint + k.material_fee_snapshot_paise), 1, 'u:' || k.guardian_user_id, k.service_id, ks.title
    from kids_service_bookings k
    join kids_services ks on ks.id = k.service_id
    where k.vendor_id = ${vendorId} and ${inIstRange(sql`k.created_at`, range)} ${only(sql`k.service_id`)}
    union all
    select 'workshop', ${istDay(sql`e.created_at`)}, null::timestamp,
      case when e.status = 'confirmed' then 'completed' when e.status = 'cancelled' then 'cancelled' else 'open' end,
      e.status = 'confirmed',
      case when e.payment_status = 'pass_redeemed' then 'kids_pass' else 'kids_booking' end,
      e.price_snapshot_paise::bigint, 1, 'u:' || e.guardian_user_id, e.workshop_id, w.title
    from kids_workshop_enrollments e
    join kids_workshops w on w.id = e.workshop_id
    where w.vendor_id = ${vendorId} and ${inIstRange(sql`e.created_at`, range)} ${only(sql`e.workshop_id`)}
  `;
}

function merchantWhere(f: MerchantFilters): SQL[] {
  const w: SQL[] = [];
  if (f.kind) w.push(sql`f.kind = ${f.kind}`);
  if (f.pay) w.push(sql`f.method = ${f.pay}`);
  if (f.status) w.push(sql`f.sgroup = ${f.status}`);
  if (f.dow) w.push(sql`extract(isodow from f.d)::int = ${Number(f.dow)}`);
  return w;
}

const SPLIT_DIM: Record<MerchantSplit, Dim> = {
  kind: { key: "kind", k: sql`b.kind` },
  pay: { key: "pay", k: sql`b.method` },
  status: { key: "status", k: sql`b.sgroup` },
};

export interface MerchantMain extends EngineResult {
  split: MerchantSplit;
}

/** Totals, time buckets, funnel counts and breakdowns for one vendor, in one query. */
export async function getMerchantAnalyticsMain(slug: string, f: MerchantFilters): Promise<MerchantMain> {
  const { vendorId } = await requireVendorAccess(slug, [...ROLES]);
  const events = orderEvents(vendorId, f.item);
  const history = orderEvents(vendorId, undefined);
  const result = await runFacts(getDb(), {
    period: f.period,
    previous: f.previous,
    granularity: f.granularity,
    facts: events,
    history: (range) => sql`select e.hh, e.d, e.counted from (${history(range)}) e`,
    where: merchantWhere(f),
    dims: [
      SPLIT_DIM.kind,
      SPLIT_DIM.pay,
      SPLIT_DIM.status,
      { key: "rawstatus", k: sql`b.kind || ':' || b.status`, l: sql`b.status` },
      { key: "weekday", k: sql`extract(isodow from b.d)::int::text` },
      { key: "customer", k: sql`b.hh`, l: sql`b.hh_name` },
      { key: "heat", k: sql`extract(isodow from b.ts)::int::text || '|' || extract(hour from b.ts)::int::text` },
    ],
    stack: SPLIT_DIM[f.split],
    extras: {
      completed: sql`count(*) filter (where b.sgroup = 'completed')`,
      cancelled: sql`count(*) filter (where b.sgroup = 'cancelled')`,
      plan_rows: sql`count(*) filter (where b.kind = 'plan')`,
      plan_delivered: sql`count(*) filter (where b.kind = 'plan' and b.status = 'delivered')`,
      plan_skipped: sql`count(*) filter (where b.kind = 'plan' and b.status in ('skipped', 'late_skip'))`,
      plan_failed: sql`count(*) filter (where b.kind = 'plan' and b.status = 'failed')`,
      s1: sql`count(*) filter (where b.stage >= 1)`,
      s2: sql`count(*) filter (where b.stage >= 2)`,
      s3: sql`count(*) filter (where b.stage >= 3)`,
    },
  });
  return { ...result, split: f.split };
}

/** Item-level breakdown: which products, services or workshops sold. */
export async function getMerchantAnalyticsItems(slug: string, f: MerchantFilters): Promise<EngineResult> {
  const { vendorId } = await requireVendorAccess(slug, [...ROLES]);
  const history = orderEvents(vendorId, undefined);
  return runFacts(getDb(), {
    period: f.period,
    previous: null,
    granularity: f.granularity,
    facts: itemEvents(vendorId, f.item),
    history: (range) => sql`select e.hh, e.d, e.counted from (${history(range)}) e`,
    where: merchantWhere(f),
    dims: [{ key: "item", k: sql`b.item_id`, l: sql`b.item_name` }],
    noSeries: true,
  });
}

export interface MerchantOptions {
  items: { id: string; name: string }[];
}

/** The vendor's own products, services and workshops, for the item filter. */
export async function getMerchantAnalyticsOptions(slug: string): Promise<MerchantOptions> {
  const { vendorId } = await requireVendorAccess(slug, [...ROLES]);
  const res = await getDb().execute(sql`
    select id, name from (
      select id, name from products where vendor_id = ${vendorId}
      union all select id, name from services where vendor_id = ${vendorId}
      union all select id, title from kids_services where vendor_id = ${vendorId}
      union all select id, title from kids_workshops where vendor_id = ${vendorId}
    ) x
    order by name
    limit 300
  `);
  return { items: res.rows as unknown as { id: string; name: string }[] };
}

export interface MerchantMisc {
  plans: { activeNow: number; started: number; ended: number };
  dayChanges: { skips: number; lateSkips: number; extras: number };
  ledger: { chargedPaise: number; collectedPaise: number };
  reviews: { count: number; ratingSum: number };
  onlinePaidPaise: number;
}

/** Plans, skips, billing and reviews in the period. Not narrowed by the order filters. */
export async function getMerchantAnalyticsMisc(slug: string, f: MerchantFilters): Promise<MerchantMisc> {
  const { vendorId } = await requireVendorAccess(slug, [...ROLES]);
  const p = f.period;
  const today = todayIST();
  const res = await getDb().execute(sql`
    select
      (select count(*)::int from subscriptions where vendor_id = ${vendorId} and starts_on <= ${today}::date and (ends_on is null or ends_on >= ${today}::date)) as plans_active,
      (select count(*)::int from subscriptions where vendor_id = ${vendorId} and starts_on between ${p.from}::date and ${p.to}::date) as plans_started,
      (select count(*)::int from subscriptions where vendor_id = ${vendorId} and ends_on between ${p.from}::date and ${p.to}::date) as plans_ended,
      (select count(*)::int from day_changes where vendor_id = ${vendorId} and service_date between ${p.from}::date and ${p.to}::date and kind = 'skip' and not is_late) as skips,
      (select count(*)::int from day_changes where vendor_id = ${vendorId} and service_date between ${p.from}::date and ${p.to}::date and kind = 'skip' and is_late) as late_skips,
      (select count(*)::int from day_changes where vendor_id = ${vendorId} and service_date between ${p.from}::date and ${p.to}::date and kind = 'extra') as extras,
      (select coalesce(sum(amount_paise) filter (where type in ('delivery', 'late_fee')), 0)::bigint from ledger_entries where vendor_id = ${vendorId} and ${inIstRange(sql`created_at`, p)}) as charged,
      (select coalesce(-sum(amount_paise) filter (where type = 'payment'), 0)::bigint from ledger_entries where vendor_id = ${vendorId} and ${inIstRange(sql`created_at`, p)}) as collected,
      (select count(*)::int from vendor_reviews where vendor_id = ${vendorId} and not is_hidden and ${inIstRange(sql`created_at`, p)}) as review_count,
      (select coalesce(sum(rating), 0)::int from vendor_reviews where vendor_id = ${vendorId} and not is_hidden and ${inIstRange(sql`created_at`, p)}) as rating_sum,
      (select coalesce(sum(amount_paise), 0)::bigint from payments where vendor_id = ${vendorId} and status = 'paid' and ${inIstRange(sql`created_at`, p)}) as online_paid
  `);
  const r = res.rows[0] as Record<string, number | string>;
  return {
    plans: { activeNow: Number(r.plans_active), started: Number(r.plans_started), ended: Number(r.plans_ended) },
    dayChanges: { skips: Number(r.skips), lateSkips: Number(r.late_skips), extras: Number(r.extras) },
    ledger: { chargedPaise: Number(r.charged), collectedPaise: Number(r.collected) },
    reviews: { count: Number(r.review_count), ratingSum: Number(r.rating_sum) },
    onlinePaidPaise: Number(r.online_paid),
  };
}

/** This vendor's customers by the month of their first counted order. Ignores the filters. */
export async function getMerchantAnalyticsCohorts(slug: string, f: MerchantFilters): Promise<CohortData> {
  const { vendorId } = await requireVendorAccess(slug, [...ROLES]);
  const history = orderEvents(vendorId, undefined);
  return runCohorts(getDb(), (range) => sql`select e.hh, e.d, e.counted from (${history(range)}) e`, f.period.to);
}
