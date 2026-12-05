/**
 * Pure shaping rules for the analytics pages: period maths in India time,
 * bucket filling, deltas, cohort tables and axis ticks. No db, next or react
 * imports. Dates are IST calendar dates as "YYYY-MM-DD"; money is integer paise.
 */

export const RANGE_PRESETS = ["today", "7d", "30d", "month", "last_month", "quarter", "year", "custom"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Today",
  "7d": "7 days",
  "30d": "30 days",
  month: "This month",
  last_month: "Last month",
  quarter: "This quarter",
  year: "12 months",
  custom: "Custom",
};

export const GRANULARITIES = ["day", "week", "month"] as const;
export type Granularity = (typeof GRANULARITIES)[number];

/** A custom range can span at most two years, so every query stays bounded. */
export const MAX_RANGE_DAYS = 731;
/** Most points a time chart draws; a finer grain than this allows is coarsened. */
export const MAX_BUCKETS = 92;

export interface Period {
  /** First day, inclusive. */
  from: string;
  /** Last day, inclusive. */
  to: string;
}

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const toUtc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** True for a real calendar date written as YYYY-MM-DD (rejects 2026-02-31). */
export function isIsoDate(v: unknown): v is string {
  return typeof v === "string" && ISO_DATE.test(v) && fromUtc(toUtc(v)) === v;
}

export function addDays(d: string, n: number): string {
  return fromUtc(toUtc(d) + n * DAY_MS);
}

/** Days in the period, counting both ends. */
export function periodDays(p: Period): number {
  return Math.round((toUtc(p.to) - toUtc(p.from)) / DAY_MS) + 1;
}

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;

function addMonths(d: string, n: number): string {
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1 + n;
  return fromUtc(Date.UTC(y + Math.floor(m / 12), ((m % 12) + 12) % 12, 1));
}

/**
 * Turns a preset (or a custom from/to pair) into inclusive IST dates.
 * A bad or missing custom range falls back to the last 30 days; a reversed
 * one is swapped; a future end is pulled back to today; anything longer than
 * two years keeps its end and loses its oldest days.
 */
export function resolvePeriod(input: { range: RangePreset; from?: string; to?: string; today: string }): Period {
  const { range, today } = input;
  switch (range) {
    case "today":
      return { from: today, to: today };
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "month":
      return { from: monthStart(today), to: today };
    case "last_month": {
      const first = addMonths(today, -1);
      return { from: first, to: addDays(monthStart(today), -1) };
    }
    case "quarter": {
      const m = Number(today.slice(5, 7)) - 1;
      return { from: addMonths(today, -(m % 3)), to: today };
    }
    case "year":
      return { from: addDays(today, -364), to: today };
    case "custom": {
      if (!isIsoDate(input.from) || !isIsoDate(input.to)) return { from: addDays(today, -29), to: today };
      let from = input.from;
      let to = input.to;
      if (from > to) [from, to] = [to, from];
      if (to > today) to = today;
      if (from > to) from = to;
      if (periodDays({ from, to }) > MAX_RANGE_DAYS) from = addDays(to, -(MAX_RANGE_DAYS - 1));
      return { from, to };
    }
  }
}

/** The same number of days, ending the day before the period starts. */
export function previousPeriod(p: Period): Period {
  const days = periodDays(p);
  return { from: addDays(p.from, -days), to: addDays(p.from, -1) };
}

/** First day of the bucket a date falls in. Weeks start on Monday, like date_trunc('week'). */
export function bucketStart(d: string, g: Granularity): string {
  if (g === "day") return d;
  if (g === "month") return monthStart(d);
  const dow = (new Date(toUtc(d)).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(d, -dow);
}

function nextBucket(start: string, g: Granularity): string {
  if (g === "day") return addDays(start, 1);
  if (g === "week") return addDays(start, 7);
  return addMonths(start, 1);
}

/** Every bucket start the period touches, oldest first. */
export function bucketStarts(p: Period, g: Granularity): string[] {
  const out: string[] = [];
  for (let b = bucketStart(p.from, g); b <= p.to; b = nextBucket(b, g)) out.push(b);
  return out;
}

/** The grain a period gets when none is asked for. */
export function defaultGranularity(p: Period): Granularity {
  const days = periodDays(p);
  if (days <= 62) return "day";
  if (days <= 190) return "week";
  return "month";
}

/** Keeps the asked-for grain unless it would draw more than MAX_BUCKETS points. */
export function resolveGranularity(p: Period, asked?: Granularity): Granularity {
  const order: Granularity[] = ["day", "week", "month"];
  let g = asked ?? defaultGranularity(p);
  while (g !== "month" && bucketStarts(p, g).length > MAX_BUCKETS) g = order[order.indexOf(g) + 1]!;
  return g;
}

/**
 * One row per bucket in the period, in order; buckets with no data get `zero`.
 * Rows whose bucket is outside the period are dropped.
 */
export function fillBuckets<T extends { bucket: string }>(p: Period, g: Granularity, rows: readonly T[], zero: (bucket: string) => T): T[] {
  const byBucket = new Map(rows.map((r) => [r.bucket, r]));
  return bucketStarts(p, g).map((b) => byBucket.get(b) ?? zero(b));
}

export interface Delta {
  /** Change in tenths of a percent (125 = +12.5%). Null when there is no earlier value to compare with. */
  permille: number | null;
  direction: "up" | "down" | "flat";
}

/** Change from `previous` to `current`, integer maths. No baseline (previous 0) gives a null percentage. */
export function delta(current: number, previous: number): Delta {
  const direction = current > previous ? "up" : current < previous ? "down" : "flat";
  if (previous === 0) return { permille: current === 0 ? 0 : null, direction };
  return { permille: Math.round(((current - previous) * 1000) / Math.abs(previous)), direction };
}

/** "+12.5%", "-3%", "0%"; "new" when there was nothing before. */
export function formatDelta(d: Delta): string {
  if (d.permille === null) return "new";
  const abs = Math.abs(d.permille);
  const body = abs % 10 === 0 || abs >= 1000 ? String(Math.round(abs / 10)) : `${Math.floor(abs / 10)}.${abs % 10}`;
  return `${d.permille > 0 ? "+" : d.permille < 0 ? "-" : ""}${body}%`;
}

/** Share of a whole in tenths of a percent (0 when the whole is 0). */
export function sharePermille(part: number, whole: number): number {
  return whole <= 0 ? 0 : Math.round((part * 1000) / whole);
}

export function formatPermille(permille: number): string {
  return permille % 10 === 0 ? `${permille / 10}%` : `${Math.floor(permille / 10)}.${permille % 10}%`;
}

/** Whole-paise average; 0 when there is nothing to average. */
export function averagePaise(totalPaise: number, count: number): number {
  return count <= 0 ? 0 : Math.round(totalPaise / count);
}

/**
 * Short rupee text for axes and tiles: ₹950, ₹12.5K, ₹3.4L, ₹1.2Cr.
 * Indian units; one decimal, dropped when it is zero.
 */
export function formatCompactINR(paise: number): string {
  const neg = paise < 0;
  const rupees = Math.round(Math.abs(paise) / 100);
  const unit = (div: number, suffix: string) => {
    const tenths = Math.round((rupees * 10) / div);
    return `${Math.floor(tenths / 10)}${tenths % 10 ? `.${tenths % 10}` : ""}${suffix}`;
  };
  const body =
    rupees >= 9_995_000 ? unit(10_000_000, "Cr") : rupees >= 99_950 ? unit(100_000, "L") : rupees >= 1_000 ? unit(1_000, "K") : new Intl.NumberFormat("en-IN").format(rupees);
  return `${neg ? "-" : ""}₹${body}`;
}

/** Counts for axes: 950, 1.2K, 3.4L. */
export function formatCompactCount(n: number): string {
  const abs = Math.abs(Math.round(n));
  const unit = (div: number, suffix: string) => {
    const tenths = Math.round((abs * 10) / div);
    return `${Math.floor(tenths / 10)}${tenths % 10 ? `.${tenths % 10}` : ""}${suffix}`;
  };
  const body = abs >= 99_950 ? unit(100_000, "L") : abs >= 1_000 ? unit(1_000, "K") : String(abs);
  return `${n < 0 ? "-" : ""}${body}`;
}

/**
 * A clean axis top and step for values from 0 to `max`: steps of 1, 2 or 5
 * times a power of ten, about `target` gridlines. Always at least one step.
 */
export function niceScale(max: number, target = 4): { top: number; step: number; ticks: number[] } {
  if (!(max > 0)) return { top: 1, step: 1, ticks: [0, 1] };
  const rough = max / target;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const unit = rough / pow;
  let step = (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * pow;
  if (step < 1) step = 1;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= top + step / 2; t += step) ticks.push(Math.round(t));
  return { top, step, ticks };
}

export interface CohortRow {
  /** First day of the month the households first ordered in. */
  cohort: string;
  /** Households in the cohort (those active in month 0). */
  size: number;
  /** One cell per later month: index 0 is the first month itself. Null for months that have not happened yet. */
  cells: ({ active: number; permille: number } | null)[];
}

/**
 * Builds the retention table from (cohort month, months since, households) rows.
 * `lastMonth` is the newest month with data, so later cells stay empty, not 0%.
 */
export function cohortMatrix(rows: readonly { cohort: string; offset: number; households: number }[], lastMonth: string, maxOffset = 5): CohortRow[] {
  const byCohort = new Map<string, Map<number, number>>();
  for (const r of rows) {
    if (r.offset < 0 || r.offset > maxOffset) continue;
    const m = byCohort.get(r.cohort) ?? new Map<number, number>();
    m.set(r.offset, (m.get(r.offset) ?? 0) + r.households);
    byCohort.set(r.cohort, m);
  }
  const last = monthStart(lastMonth);
  return [...byCohort.keys()].sort().map((cohort) => {
    const m = byCohort.get(cohort)!;
    const size = m.get(0) ?? 0;
    const cells: CohortRow["cells"] = [];
    for (let o = 0; o <= maxOffset; o++) {
      if (addMonths(cohort, o) > last) cells.push(null);
      else {
        const active = m.get(o) ?? 0;
        cells.push({ active, permille: sharePermille(active, size) });
      }
    }
    return { cohort, size, cells };
  });
}

/** Months between two month starts (b - a). */
export function monthsBetween(a: string, b: string): number {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + (Number(b.slice(5, 7)) - Number(a.slice(5, 7)));
}

/** First day of the month `n` months from the one `d` is in. */
export function shiftMonth(d: string, n: number): string {
  return addMonths(d, n);
}

/**
 * Keeps the `keep` largest rows and folds the rest into one "Other" row, so a
 * chart never needs more colours than the palette has. Order: largest first.
 */
export function foldTail<T extends { key: string; label: string }>(
  rows: readonly T[],
  keep: number,
  size: (r: T) => number,
  merge: (rest: readonly T[]) => T
): T[] {
  const sorted = [...rows].sort((a, b) => size(b) - size(a) || a.label.localeCompare(b.label));
  if (sorted.length <= keep) return sorted;
  return [...sorted.slice(0, keep), merge(sorted.slice(keep))];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "5 Dec" or, with the year, "5 Dec 2026". The input is already an IST date, so no timezone maths. */
export function formatDay(d: string, withYear = false): string {
  const base = `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
  return withYear ? `${base} ${d.slice(0, 4)}` : base;
}

export function formatMonth(d: string): string {
  return `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}

/** Label for one bucket on an axis or in a table. */
export function bucketLabel(bucket: string, g: Granularity): string {
  if (g === "month") return formatMonth(bucket);
  if (g === "week") return `Week of ${formatDay(bucket)}`;
  return formatDay(bucket);
}

/** "1 Nov to 30 Nov 2026" (one date when the period is a single day). */
export function periodLabel(p: Period): string {
  if (p.from === p.to) return formatDay(p.to, true);
  const sameYear = p.from.slice(0, 4) === p.to.slice(0, 4);
  return `${formatDay(p.from, !sameYear)} to ${formatDay(p.to, true)}`;
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
