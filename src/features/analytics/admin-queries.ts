import "server-only";

import { sql, type SQL } from "drizzle-orm";
import type { Period } from "@/core/analytics";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth/session";
import { inIstRange, istClock, istDay, runCohorts, runFacts, type CohortRaw, type Dim, type EngineResult } from "./engine";
import type { AdminFilters, AdminSplit } from "./filters";

/**
 * Platform-wide analytics for /admin/analytics. Every function starts with
 * requireAdmin(). One row of "facts" is one order-like event from any part of
 * the marketplace:
 *
 *   plan      a plan delivery (orders), dated by service date, on the monthly bill
 *   order     a one-time app order (shop_orders), dated when placed
 *   booking   a service booking (bookings), dated when booked
 *   kids      a Kids Zone session booking, dated when booked
 *   workshop  a Kids Zone workshop enrolment, dated when enrolled
 *   store     a RUXs Store order (no vendor), dated when placed
 *
 * "Counted" rows are the ones sales are summed over: delivered plan
 * deliveries, and orders, bookings and enrolments that were placed and not
 * cancelled, declined or left unpaid at checkout.
 */

const SALES_NOTE_STATUSES = {
  shop: sql`('placed', 'accepted', 'out_for_delivery', 'delivered')`,
  store: sql`('placed', 'packed', 'out_for_delivery', 'delivered')`,
};

function adminEvents(range: Period): SQL {
  return sql`
    select 'plan'::text as kind, o.vendor_id, o.service_date as d, null::timestamp as ts, o.status,
      case o.status when 'delivered' then 'completed' when 'confirmed' then 'open' else 'cancelled' end as sgroup,
      (o.status = 'delivered') as counted, 'monthly_bill'::text as method,
      (o.unit_price_paise::bigint * o.qty) as amount, o.qty,
      coalesce(c.user_id, 'c:' || o.customer_id) as hh
    from orders o
    join customers c on c.id = o.customer_id
    where o.service_date between ${range.from}::date and ${range.to}::date
    union all
    select 'order', s.vendor_id, ${istDay(sql`s.created_at`)}, ${istClock(sql`s.created_at`)}, s.status,
      case when s.status = 'delivered' then 'completed' when s.status in ('cancelled', 'rejected') then 'cancelled' else 'open' end,
      s.status in ${SALES_NOTE_STATUSES.shop}, s.payment_mode, s.total_paise::bigint, 1, s.user_id
    from shop_orders s
    where ${inIstRange(sql`s.created_at`, range)}
    union all
    select 'booking', b.vendor_id, ${istDay(sql`b.created_at`)}, ${istClock(sql`b.created_at`)}, b.status,
      case when b.status = 'done' then 'completed' when b.status in ('cancelled', 'no_show') then 'cancelled' else 'open' end,
      b.status in ('confirmed', 'done'), b.payment_mode, b.price_paise::bigint, 1, coalesce(b.user_id, 'c:' || b.customer_id)
    from bookings b
    where ${inIstRange(sql`b.created_at`, range)}
    union all
    select 'kids', k.vendor_id, ${istDay(sql`k.created_at`)}, ${istClock(sql`k.created_at`)}, k.booking_status,
      case when k.booking_status = 'completed' then 'completed' when k.booking_status = 'cancelled' then 'cancelled' else 'open' end,
      k.booking_status in ('confirmed', 'completed'),
      case when k.payment_status = 'pass_redeemed' then 'kids_pass' else 'kids_booking' end,
      (k.price_snapshot_paise::bigint + k.material_fee_snapshot_paise), 1, k.guardian_user_id
    from kids_service_bookings k
    where ${inIstRange(sql`k.created_at`, range)}
    union all
    select 'workshop', w.vendor_id, ${istDay(sql`e.created_at`)}, ${istClock(sql`e.created_at`)}, e.status,
      case when e.status = 'confirmed' then 'completed' when e.status = 'cancelled' then 'cancelled' else 'open' end,
      e.status = 'confirmed',
      case when e.payment_status = 'pass_redeemed' then 'kids_pass' else 'kids_booking' end,
      e.price_snapshot_paise::bigint, 1, e.guardian_user_id
    from kids_workshop_enrollments e
    join kids_workshops w on w.id = e.workshop_id
    where ${inIstRange(sql`e.created_at`, range)}
    union all
    select 'store', null, ${istDay(sql`so.created_at`)}, ${istClock(sql`so.created_at`)}, so.status,
      case when so.status = 'delivered' then 'completed' when so.status in ('cancelled', 'returned') then 'cancelled' else 'open' end,
      so.status in ${SALES_NOTE_STATUSES.store}, so.payment_mode, so.total_paise::bigint, 1, so.user_id
    from store_orders so
    where ${inIstRange(sql`so.created_at`, range)}
  `;
}

/** Events joined to their vendor, with the columns filters and breakdowns use. */
function adminFacts(range: Period): SQL {
  return sql`
    select e.*, v.slug as vslug,
      coalesce(v.name, 'RUXs Store') as vname,
      case when e.kind = 'store' then 'ruxs_store' when v.vendor_type like 'kids%' then 'kids' else v.vendor_type end as tgroup,
      v.category_id, cat.label as category_label, v.city, v.area
    from (${adminEvents(range)}) e
    left join vendors v on v.id = e.vendor_id
    left join categories cat on cat.id = v.category_id
  `;
}

const adminHistory = (range: Period): SQL => sql`select e.hh, e.d, e.counted from (${adminEvents(range)}) e`;

function adminWhere(f: AdminFilters): SQL[] {
  const w: SQL[] = [];
  if (f.type) w.push(sql`f.tgroup = ${f.type}`);
  if (f.vendor) w.push(sql`f.vslug = ${f.vendor}`);
  if (f.category) w.push(sql`f.category_id = ${f.category}`);
  if (f.city) w.push(sql`f.city = ${f.city}`);
  if (f.area) w.push(sql`f.area = ${f.area}`);
  if (f.pay) w.push(sql`f.method = ${f.pay}`);
  if (f.status) w.push(sql`f.sgroup = ${f.status}`);
  if (f.source) w.push(sql`f.kind = ${f.source}`);
  return w;
}

const SPLIT_DIM: Record<AdminSplit, Dim> = {
  type: { key: "type", k: sql`b.tgroup` },
  source: { key: "source", k: sql`b.kind` },
  pay: { key: "pay", k: sql`b.method` },
  category: { key: "category", k: sql`coalesce(b.category_id, 'ruxs_store')`, l: sql`coalesce(b.category_label, 'RUXs Store')` },
  status: { key: "status", k: sql`b.sgroup` },
};

const ADMIN_DIMS: Dim[] = [
  SPLIT_DIM.type,
  SPLIT_DIM.source,
  SPLIT_DIM.pay,
  SPLIT_DIM.category,
  SPLIT_DIM.status,
  { key: "vendor", k: sql`coalesce(b.vslug, 'ruxs-store')`, l: sql`b.vname` },
  { key: "area", k: sql`case when b.kind = 'store' then null else coalesce(b.city, '') || '|' || coalesce(b.area, '') end`, l: sql`concat_ws(', ', nullif(b.area, ''), nullif(b.city, ''))` },
  { key: "rawstatus", k: sql`b.kind || ':' || b.status`, l: sql`b.status` },
  { key: "heat", k: sql`extract(isodow from b.ts)::int::text || '|' || extract(hour from b.ts)::int::text` },
];

export interface AdminMain extends EngineResult {
  split: AdminSplit;
}

/** Totals, time buckets and every breakdown for the admin page, in one query. */
export async function getAdminAnalyticsMain(f: AdminFilters): Promise<AdminMain> {
  await requireAdmin();
  const result = await runFacts(getDb(), {
    period: f.period,
    previous: f.previous,
    granularity: f.granularity,
    facts: adminFacts,
    history: adminHistory,
    where: adminWhere(f),
    household: f.hh,
    dims: ADMIN_DIMS,
    stack: SPLIT_DIM[f.split],
    extras: {
      completed: sql`count(*) filter (where b.sgroup = 'completed')`,
      cancelled: sql`count(*) filter (where b.sgroup = 'cancelled')`,
      vendors: sql`count(distinct b.vendor_id) filter (where b.counted)`,
    },
  });
  return { ...result, split: f.split };
}

export interface AdminOptions {
  vendors: { slug: string; name: string; type: string }[];
  categories: { id: string; label: string }[];
  cities: string[];
  areas: { city: string; area: string }[];
}

/** Choices for the filter bar. Small lookups, one round trip. */
export async function getAdminAnalyticsOptions(): Promise<AdminOptions> {
  await requireAdmin();
  const res = await getDb().execute(sql`
    select
      (select coalesce(json_agg(json_build_object('slug', v.slug, 'name', v.name, 'type', v.vendor_type) order by v.name), '[]'::json) from vendors v) as vendors,
      (select coalesce(json_agg(json_build_object('id', c.id, 'label', c.label) order by c.sort, c.label), '[]'::json) from categories c) as categories,
      (select coalesce(json_agg(x.city order by x.city), '[]'::json) from (select distinct city from vendors where city <> '') x) as cities,
      (select coalesce(json_agg(json_build_object('city', x.city, 'area', x.area) order by x.city, x.area), '[]'::json)
         from (select distinct city, area from vendors where coalesce(area, '') <> '') x) as areas
  `);
  return res.rows[0] as unknown as AdminOptions;
}

export interface AdminMisc {
  applications: { received: number; contacted: number; approved: number; rejected: number; firstOrder: number };
  newVendors: number;
  newHouseholdAccounts: number;
  tickets: { opened: number; resolved: number };
  onlinePayments: { paid: number; failed: number; paidPaise: number };
}

/**
 * Counts that are not order events: vendor applications received in the
 * period and how far they got, sign-ups, support tickets and online payments.
 */
export async function getAdminAnalyticsMisc(f: AdminFilters): Promise<AdminMisc> {
  await requireAdmin();
  const p = f.period;
  const res = await getDb().execute(sql`
    with apps as (
      select a.status, a.vendor_id,
        (a.vendor_id is not null and (
          exists (select 1 from orders o where o.vendor_id = a.vendor_id and o.status = 'delivered')
          or exists (select 1 from shop_orders s where s.vendor_id = a.vendor_id and s.status in ${SALES_NOTE_STATUSES.shop})
          or exists (select 1 from bookings b where b.vendor_id = a.vendor_id and b.status in ('confirmed', 'done'))
          or exists (select 1 from kids_service_bookings k where k.vendor_id = a.vendor_id and k.booking_status in ('confirmed', 'completed'))
          or exists (select 1 from kids_workshop_enrollments e join kids_workshops w on w.id = e.workshop_id where w.vendor_id = a.vendor_id and e.status = 'confirmed')
        )) as has_order
      from vendor_applications a
      where ${inIstRange(sql`a.created_at`, p)}
    ),
    pay as (
      select status, amount_paise from payments where ${inIstRange(sql`created_at`, p)}
      union all
      select case when status in ('paid', 'refunded') then 'paid' when status = 'failed' then 'failed' else 'created' end, amount_paise
      from store_payments where ${inIstRange(sql`created_at`, p)}
    )
    select
      (select count(*)::int from apps) as app_received,
      (select count(*)::int from apps where status in ('contacted', 'approved')) as app_contacted,
      (select count(*)::int from apps where status = 'approved') as app_approved,
      (select count(*)::int from apps where status = 'rejected') as app_rejected,
      (select count(*)::int from apps where status = 'approved' and has_order) as app_first_order,
      (select count(*)::int from vendors where ${inIstRange(sql`created_at`, p)}) as new_vendors,
      (select count(*)::int from consumers where ${inIstRange(sql`created_at`, p)}) as new_accounts,
      (select count(*)::int from support_tickets where ${inIstRange(sql`created_at`, p)}) as tickets_opened,
      (select count(*)::int from support_tickets where resolved_at is not null and ${inIstRange(sql`resolved_at`, p)}) as tickets_resolved,
      (select count(*)::int from pay where status = 'paid') as pay_paid,
      (select count(*)::int from pay where status = 'failed') as pay_failed,
      (select coalesce(sum(amount_paise), 0)::bigint from pay where status = 'paid') as pay_paid_paise
  `);
  const r = res.rows[0] as Record<string, number | string>;
  return {
    applications: {
      received: Number(r.app_received),
      contacted: Number(r.app_contacted),
      approved: Number(r.app_approved),
      rejected: Number(r.app_rejected),
      firstOrder: Number(r.app_first_order),
    },
    newVendors: Number(r.new_vendors),
    newHouseholdAccounts: Number(r.new_accounts),
    tickets: { opened: Number(r.tickets_opened), resolved: Number(r.tickets_resolved) },
    onlinePayments: { paid: Number(r.pay_paid), failed: Number(r.pay_failed), paidPaise: Number(r.pay_paid_paise) },
  };
}

export interface CohortData {
  rows: CohortRaw[];
  firstCohort: string;
  lastMonth: string;
}

/** Households by first-order month across the whole marketplace. Ignores the dimension filters. */
export async function getAdminAnalyticsCohorts(f: AdminFilters): Promise<CohortData> {
  await requireAdmin();
  return runCohorts(getDb(), adminHistory, f.period.to);
}
