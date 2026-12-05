import "server-only";

import { sql, type SQL } from "drizzle-orm";
import { addDays, bucketStarts, fillBuckets, monthsBetween, shiftMonth, type Granularity, type Period } from "@/core/analytics";
import type { getDb } from "@/db";

/**
 * The shared aggregation behind the three analytics surfaces. A surface hands
 * over a "facts" SELECT (one row per order-like event, already scoped by its
 * auth guard) and this module turns it into totals, time buckets and
 * per-dimension breakdowns in one grouped query. Never call it without a
 * surface guard: it trusts the facts it is given.
 *
 * Facts columns every surface provides:
 *   d date (IST day) · ts timestamp (IST wall clock, null when the row has no
 *   order time) · counted boolean (counts towards sales) · amount bigint
 *   (paise) · qty int · hh text (household key)
 */

type Db = ReturnType<typeof getDb>;

export type FactsBuilder = (range: Period) => SQL;

export interface Dim {
  key: string;
  /** Group key, over alias `b`. Rows where it is null are left out of this breakdown. */
  k: SQL;
  /** Display label, over alias `b`. */
  l?: SQL;
}

export interface EngineInput {
  period: Period;
  /** Set to also load the period before, for deltas and the comparison line. */
  previous: Period | null;
  granularity: Granularity;
  facts: FactsBuilder;
  /** Slim facts (hh, d, counted) over the look-back window, used to tell new households from returning ones. */
  history: FactsBuilder;
  /** Filters over alias `f`. */
  where: SQL[];
  household?: "new" | "returning";
  dims: Dim[];
  stack?: Dim;
  /** Extra aggregates over alias `b`, each returning an integer or bigint. */
  extras?: Record<string, SQL>;
  /** Skip the per-bucket rows (for item-level breakdowns that only need rankings). */
  noSeries?: boolean;
}

export interface Agg {
  /** Every row, whatever its status. */
  rows: number;
  /** Rows that count towards sales. */
  n: number;
  valuePaise: number;
  units: number;
  households: number;
  newHouseholds: number;
  x: Record<string, number>;
}

export interface DimRow extends Agg {
  key: string;
  label: string;
}

export interface BucketRow extends Agg {
  bucket: string;
}

export interface StackRow extends DimRow {
  bucket: string;
}

export interface EngineResult {
  period: Period;
  previous: Period | null;
  granularity: Granularity;
  total: Agg;
  prevTotal: Agg | null;
  buckets: BucketRow[];
  /** Previous-period buckets, aligned by position with `buckets` (missing ones are zero). */
  prevBuckets: BucketRow[] | null;
  stack: StackRow[];
  dims: Record<string, DimRow[]>;
}

/** First orders are looked for this far back, so "new household" stays a bounded question. */
export const HISTORY_DAYS = 730;

const zeroAgg = (extras: string[]): Agg => ({
  rows: 0,
  n: 0,
  valuePaise: 0,
  units: 0,
  households: 0,
  newHouseholds: 0,
  x: Object.fromEntries(extras.map((e) => [e, 0])),
});

/** `col` (timestamptz) inside the IST days of the range. Written so a btree index on the column can be used. */
export function inIstRange(col: SQL, range: Period): SQL {
  return sql`${col} >= (${range.from}::date::timestamp at time zone 'Asia/Kolkata') and ${col} < ((${range.to}::date + 1)::timestamp at time zone 'Asia/Kolkata')`;
}

export const istDay = (col: SQL) => sql`(${col} at time zone 'Asia/Kolkata')::date`;
export const istClock = (col: SQL) => sql`(${col} at time zone 'Asia/Kolkata')`;

export function andAll(parts: SQL[]): SQL {
  return parts.length === 0 ? sql`true` : sql.join(parts.map((p) => sql`(${p})`), sql` and `);
}

interface RawRow {
  period: string;
  dim: string;
  k: string;
  l: string | null;
  rows_all: number;
  n: number;
  value: string;
  units: string;
  hh: number;
  new_hh: number;
  [extra: string]: unknown;
}

export async function runFacts(db: Db, input: EngineInput): Promise<EngineResult> {
  const { period, previous, granularity } = input;
  const scanFrom = previous ? previous.from : period.from;
  const extraNames = Object.keys(input.extras ?? {});
  for (const name of extraNames) {
    if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`Bad extra aggregate name: ${name}`);
  }

  const groups: SQL[] = [sql`('total', '', '')`];
  if (!input.noSeries) groups.push(sql`('bucket', b.bucket::text, '')`);
  if (input.stack && !input.noSeries) {
    groups.push(sql`('stack', b.bucket::text || '|' || (${input.stack.k})::text, (${input.stack.l ?? input.stack.k})::text)`);
  }
  for (const dim of input.dims) {
    if (!/^[a-z][a-z0-9_]*$/.test(dim.key)) throw new Error(`Bad dimension key: ${dim.key}`);
    groups.push(sql`(${sql.raw(`'d:${dim.key}'`)}, (${dim.k})::text, (${dim.l ?? dim.k})::text)`);
  }

  const periodStart = sql`case b.period when 'cur' then ${period.from}::date else ${scanFrom}::date end`;
  const householdFilter =
    input.household === "new" ? sql`fi.first_d >= ${periodStart}` : input.household === "returning" ? sql`fi.first_d < ${periodStart}` : sql`true`;

  const extraCols = extraNames.map((name) => sql`, coalesce(${input.extras![name]!}, 0)::bigint as ${sql.raw(`"x_${name}"`)}`);

  const query = sql`
    with base as (
      select f.*,
        case when f.d >= ${period.from}::date then 'cur' else 'prev' end as period,
        date_trunc(${granularity}::text, f.d::timestamp)::date as bucket
      from (${input.facts({ from: scanFrom, to: period.to })}) f
      where ${andAll(input.where)}
    ),
    firsts as (
      select h.hh, min(h.d) as first_d
      from (${input.history({ from: addDays(period.to, -HISTORY_DAYS), to: period.to })}) h
      where h.counted and h.hh is not null
      group by h.hh
    )
    select b.period, g.dim, g.k, max(g.l) as l,
      count(*)::int as rows_all,
      (count(*) filter (where b.counted))::int as n,
      coalesce(sum(b.amount) filter (where b.counted), 0)::bigint as value,
      coalesce(sum(b.qty) filter (where b.counted), 0)::bigint as units,
      (count(distinct b.hh) filter (where b.counted))::int as hh,
      (count(distinct b.hh) filter (where b.counted and fi.first_d >= ${periodStart}))::int as new_hh
      ${sql.join(extraCols, sql``)}
    from base b
    left join firsts fi on fi.hh = b.hh
    cross join lateral (values ${sql.join(groups, sql`, `)}) as g(dim, k, l)
    where g.k is not null
      and (b.period = 'cur' or g.dim in ('total', 'bucket'))
      and ${householdFilter}
    group by b.period, g.dim, g.k
  `;

  const res = await db.execute(query);
  const rows = res.rows as unknown as RawRow[];

  const toAgg = (r: RawRow): Agg => ({
    rows: Number(r.rows_all),
    n: Number(r.n),
    valuePaise: Number(r.value),
    units: Number(r.units),
    households: Number(r.hh),
    newHouseholds: Number(r.new_hh),
    x: Object.fromEntries(extraNames.map((e) => [e, Number(r[`x_${e}`] ?? 0)])),
  });

  let total = zeroAgg(extraNames);
  let prevTotal: Agg | null = previous ? zeroAgg(extraNames) : null;
  const cur: BucketRow[] = [];
  const prev: BucketRow[] = [];
  const stack: StackRow[] = [];
  const dims: Record<string, DimRow[]> = Object.fromEntries(input.dims.map((d) => [d.key, []]));

  for (const r of rows) {
    const agg = toAgg(r);
    if (r.dim === "total") {
      if (r.period === "cur") total = agg;
      else if (previous) prevTotal = agg;
    } else if (r.dim === "bucket") {
      (r.period === "cur" ? cur : prev).push({ ...agg, bucket: r.k });
    } else if (r.dim === "stack") {
      const cut = r.k.indexOf("|");
      stack.push({ ...agg, bucket: r.k.slice(0, cut), key: r.k.slice(cut + 1), label: r.l ?? r.k.slice(cut + 1) });
    } else if (r.dim.startsWith("d:")) {
      dims[r.dim.slice(2)]?.push({ ...agg, key: r.k, label: r.l ?? r.k });
    }
  }
  for (const list of Object.values(dims)) list.sort((a, b) => b.valuePaise - a.valuePaise || b.n - a.n || b.rows - a.rows || a.label.localeCompare(b.label));

  const zeroBucket = (bucket: string): BucketRow => ({ ...zeroAgg(extraNames), bucket });
  const buckets = input.noSeries ? [] : fillBuckets(period, granularity, cur, zeroBucket);
  let prevBuckets: BucketRow[] | null = null;
  if (previous && !input.noSeries) {
    const filled = fillBuckets(previous, granularity, prev, zeroBucket);
    // Align by position from the end, so "this week" always sits over "the week before the period".
    prevBuckets = buckets.map((_, i) => filled[filled.length - buckets.length + i] ?? zeroBucket(""));
  }

  return { period, previous, granularity, total, prevTotal, buckets, prevBuckets, stack, dims };
}

export interface CohortRaw {
  cohort: string;
  offset: number;
  households: number;
}

/** How many monthly cohorts the retention table shows. */
export const COHORT_MONTHS = 6;

/**
 * Households by the month of their first counted order, and how many of them
 * ordered again in each later month. Reads the look-back window only.
 */
export async function runCohorts(db: Db, history: FactsBuilder, to: string): Promise<{ rows: CohortRaw[]; firstCohort: string; lastMonth: string }> {
  const lastMonth = shiftMonth(to, 0);
  const firstCohort = shiftMonth(to, -(COHORT_MONTHS - 1));
  const res = await db.execute(sql`
    with active as (
      select h.hh, date_trunc('month', h.d::timestamp)::date as m
      from (${history({ from: addDays(to, -HISTORY_DAYS), to })}) h
      where h.counted and h.hh is not null
      group by 1, 2
    ),
    firsts as (select hh, min(m) as c from active group by hh)
    select to_char(f.c, 'YYYY-MM-DD') as cohort, to_char(a.m, 'YYYY-MM-DD') as month, count(*)::int as households
    from active a
    join firsts f on f.hh = a.hh
    where f.c >= ${firstCohort}::date
    group by 1, 2
    order by 1, 2
  `);
  const rows = (res.rows as unknown as { cohort: string; month: string; households: number }[]).map((r) => ({
    cohort: r.cohort,
    offset: monthsBetween(r.cohort, r.month),
    households: Number(r.households),
  }));
  return { rows, firstCohort, lastMonth };
}

/** Bucket list for a period, re-exported so pages do not reach into core for one call. */
export const periodBuckets = bucketStarts;
