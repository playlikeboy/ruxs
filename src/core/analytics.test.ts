import { describe, expect, test } from "bun:test";
import {
  addDays,
  averagePaise,
  bucketLabel,
  bucketStart,
  bucketStarts,
  cohortMatrix,
  defaultGranularity,
  delta,
  fillBuckets,
  foldTail,
  formatCompactCount,
  formatCompactINR,
  formatDelta,
  formatPermille,
  isIsoDate,
  MAX_BUCKETS,
  MAX_RANGE_DAYS,
  monthsBetween,
  niceScale,
  periodDays,
  periodLabel,
  previousPeriod,
  resolveGranularity,
  resolvePeriod,
  sharePermille,
} from "./analytics";

const today = "2026-12-05";

describe("resolvePeriod", () => {
  test("presets are inclusive IST dates ending today", () => {
    expect(resolvePeriod({ range: "today", today })).toEqual({ from: today, to: today });
    expect(resolvePeriod({ range: "7d", today })).toEqual({ from: "2026-11-29", to: today });
    expect(resolvePeriod({ range: "30d", today })).toEqual({ from: "2026-11-06", to: today });
    expect(resolvePeriod({ range: "month", today })).toEqual({ from: "2026-12-01", to: today });
    expect(resolvePeriod({ range: "year", today })).toEqual({ from: "2025-12-06", to: today });
  });

  test("last month is the whole previous calendar month, across a year end too", () => {
    expect(resolvePeriod({ range: "last_month", today })).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(resolvePeriod({ range: "last_month", today: "2027-01-15" })).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(resolvePeriod({ range: "last_month", today: "2028-03-31" })).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  test("this quarter starts on the calendar quarter", () => {
    expect(resolvePeriod({ range: "quarter", today })).toEqual({ from: "2026-10-01", to: today });
    expect(resolvePeriod({ range: "quarter", today: "2027-01-02" })).toEqual({ from: "2027-01-01", to: "2027-01-02" });
    expect(resolvePeriod({ range: "quarter", today: "2026-06-30" })).toEqual({ from: "2026-04-01", to: "2026-06-30" });
  });

  test("custom ranges are swapped, clamped to today and capped at two years", () => {
    expect(resolvePeriod({ range: "custom", from: "2026-11-10", to: "2026-11-01", today })).toEqual({ from: "2026-11-01", to: "2026-11-10" });
    expect(resolvePeriod({ range: "custom", from: "2026-12-01", to: "2027-03-01", today })).toEqual({ from: "2026-12-01", to: today });
    expect(resolvePeriod({ range: "custom", from: "2027-01-01", to: "2027-03-01", today })).toEqual({ from: today, to: today });
    const capped = resolvePeriod({ range: "custom", from: "2020-01-01", to: today, today });
    expect(capped.to).toBe(today);
    expect(periodDays(capped)).toBe(MAX_RANGE_DAYS);
  });

  test("a broken custom range falls back to 30 days", () => {
    expect(resolvePeriod({ range: "custom", from: "2026-02-31", to: "2026-03-01", today })).toEqual({ from: "2026-11-06", to: today });
    expect(resolvePeriod({ range: "custom", today })).toEqual({ from: "2026-11-06", to: today });
  });
});

describe("dates", () => {
  test("isIsoDate rejects impossible dates and other shapes", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-2-3")).toBe(false);
    expect(isIsoDate("'; drop table orders;--")).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });

  test("previousPeriod is the same length, ending the day before", () => {
    expect(previousPeriod({ from: "2026-11-06", to: "2026-12-05" })).toEqual({ from: "2026-10-07", to: "2026-11-05" });
    expect(previousPeriod({ from: today, to: today })).toEqual({ from: "2026-12-04", to: "2026-12-04" });
    const p = { from: "2026-03-01", to: "2026-03-31" };
    expect(periodDays(previousPeriod(p))).toBe(periodDays(p));
  });

  test("addDays crosses months and leap days", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });
});

describe("buckets", () => {
  test("weeks start on Monday, months on the 1st", () => {
    expect(bucketStart("2026-12-05", "week")).toBe("2026-11-30"); // a Saturday
    expect(bucketStart("2026-11-30", "week")).toBe("2026-11-30"); // a Monday
    expect(bucketStart("2026-12-06", "week")).toBe("2026-11-30"); // a Sunday
    expect(bucketStart("2026-12-05", "month")).toBe("2026-12-01");
    expect(bucketStart("2026-12-05", "day")).toBe("2026-12-05");
  });

  test("bucketStarts covers a partial first and last bucket", () => {
    expect(bucketStarts({ from: "2026-11-28", to: "2026-12-05" }, "week")).toEqual(["2026-11-23", "2026-11-30"]);
    expect(bucketStarts({ from: "2026-10-15", to: "2026-12-05" }, "month")).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
    expect(bucketStarts({ from: "2026-12-03", to: "2026-12-05" }, "day")).toEqual(["2026-12-03", "2026-12-04", "2026-12-05"]);
  });

  test("fillBuckets adds zero rows, keeps order and drops strays", () => {
    const rows = [
      { bucket: "2026-12-05", n: 4 },
      { bucket: "2026-12-03", n: 2 },
      { bucket: "2026-11-01", n: 9 },
    ];
    expect(fillBuckets({ from: "2026-12-03", to: "2026-12-05" }, "day", rows, (bucket) => ({ bucket, n: 0 }))).toEqual([
      { bucket: "2026-12-03", n: 2 },
      { bucket: "2026-12-04", n: 0 },
      { bucket: "2026-12-05", n: 4 },
    ]);
  });

  test("granularity defaults by length and never exceeds the bucket cap", () => {
    expect(defaultGranularity({ from: "2026-11-06", to: today })).toBe("day");
    expect(defaultGranularity({ from: "2026-08-01", to: today })).toBe("week");
    expect(defaultGranularity({ from: "2025-12-06", to: today })).toBe("month");
    const year = { from: "2025-12-06", to: today };
    expect(resolveGranularity(year, "day")).toBe("week");
    expect(bucketStarts(year, resolveGranularity(year, "day")).length).toBeLessThanOrEqual(MAX_BUCKETS);
    expect(resolveGranularity({ from: "2024-12-06", to: today }, "day")).toBe("month");
    expect(resolveGranularity({ from: "2026-11-06", to: today }, "month")).toBe("month");
    expect(resolveGranularity({ from: "2026-11-06", to: today })).toBe("day");
  });

  test("bucket and period labels", () => {
    expect(bucketLabel("2026-12-01", "month")).toBe("Dec 2026");
    expect(bucketLabel("2026-11-30", "week")).toBe("Week of 30 Nov");
    expect(bucketLabel("2026-12-05", "day")).toBe("5 Dec");
    expect(periodLabel({ from: "2026-11-06", to: "2026-12-05" })).toBe("6 Nov to 5 Dec 2026");
    expect(periodLabel({ from: "2025-12-06", to: "2026-12-05" })).toBe("6 Dec 2025 to 5 Dec 2026");
    expect(periodLabel({ from: today, to: today })).toBe("5 Dec 2026");
  });
});

describe("delta", () => {
  test("integer tenths of a percent", () => {
    expect(delta(125, 100)).toEqual({ permille: 250, direction: "up" });
    expect(delta(90, 120)).toEqual({ permille: -250, direction: "down" });
    expect(delta(100, 100)).toEqual({ permille: 0, direction: "flat" });
    expect(delta(1, 3)).toEqual({ permille: -667, direction: "down" });
  });

  test("no baseline is 'new', not infinity", () => {
    expect(delta(5, 0)).toEqual({ permille: null, direction: "up" });
    expect(delta(0, 0)).toEqual({ permille: 0, direction: "flat" });
    expect(formatDelta(delta(5, 0))).toBe("new");
  });

  test("formatting", () => {
    expect(formatDelta(delta(125, 100))).toBe("+25%");
    expect(formatDelta(delta(1, 3))).toBe("-66.7%");
    expect(formatDelta(delta(100, 100))).toBe("0%");
    expect(formatDelta(delta(5000, 100))).toBe("+4900%");
  });

  test("shares and averages never divide by zero", () => {
    expect(sharePermille(1, 3)).toBe(333);
    expect(sharePermille(1, 0)).toBe(0);
    expect(formatPermille(333)).toBe("33.3%");
    expect(formatPermille(500)).toBe("50%");
    expect(averagePaise(1000, 3)).toBe(333);
    expect(averagePaise(1000, 0)).toBe(0);
  });
});

describe("compact formats and axes", () => {
  test("rupees use Indian units from integer paise", () => {
    expect(formatCompactINR(95_000)).toBe("₹950");
    expect(formatCompactINR(1_250_000)).toBe("₹12.5K");
    expect(formatCompactINR(34_000_000)).toBe("₹3.4L");
    expect(formatCompactINR(1_200_000_000)).toBe("₹1.2Cr");
    expect(formatCompactINR(-250_000)).toBe("-₹2.5K");
    expect(formatCompactINR(0)).toBe("₹0");
    expect(formatCompactINR(9_999_900)).toBe("₹1L");
  });

  test("counts", () => {
    expect(formatCompactCount(950)).toBe("950");
    expect(formatCompactCount(1200)).toBe("1.2K");
    expect(formatCompactCount(340000)).toBe("3.4L");
  });

  test("niceScale picks 1/2/5 steps that cover the maximum", () => {
    expect(niceScale(0)).toEqual({ top: 1, step: 1, ticks: [0, 1] });
    expect(niceScale(3)).toEqual({ top: 3, step: 1, ticks: [0, 1, 2, 3] });
    expect(niceScale(87)).toEqual({ top: 100, step: 50, ticks: [0, 50, 100] });
    expect(niceScale(70)).toEqual({ top: 80, step: 20, ticks: [0, 20, 40, 60, 80] });
    const s = niceScale(1_234_567);
    expect(s.top).toBeGreaterThanOrEqual(1_234_567);
    expect(s.ticks.at(-1)).toBe(s.top);
    expect(s.ticks.length).toBeLessThanOrEqual(7);
  });
});

describe("cohortMatrix", () => {
  const rows = [
    { cohort: "2026-10-01", offset: 0, households: 10 },
    { cohort: "2026-10-01", offset: 1, households: 6 },
    { cohort: "2026-10-01", offset: 2, households: 4 },
    { cohort: "2026-11-01", offset: 0, households: 8 },
    { cohort: "2026-12-01", offset: 0, households: 3 },
  ];

  test("percentages are of the cohort size; months with no orders are 0%, future months are empty", () => {
    const m = cohortMatrix(rows, "2026-12-05", 3);
    expect(m.map((r) => r.cohort)).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
    expect(m[0]).toEqual({
      cohort: "2026-10-01",
      size: 10,
      cells: [{ active: 10, permille: 1000 }, { active: 6, permille: 600 }, { active: 4, permille: 400 }, null],
    });
    expect(m[1]!.cells).toEqual([{ active: 8, permille: 1000 }, { active: 0, permille: 0 }, null, null]);
    expect(m[2]!.cells).toEqual([{ active: 3, permille: 1000 }, null, null, null]);
  });

  test("ignores offsets outside the table", () => {
    expect(cohortMatrix([{ cohort: "2026-10-01", offset: 9, households: 1 }], "2026-12-05", 3)).toEqual([]);
    expect(monthsBetween("2026-10-01", "2027-01-01")).toBe(3);
  });
});

describe("foldTail", () => {
  const rows = [
    { key: "a", label: "A", n: 5 },
    { key: "b", label: "B", n: 9 },
    { key: "c", label: "C", n: 1 },
    { key: "d", label: "D", n: 2 },
  ];
  const merge = (rest: readonly (typeof rows)[number][]) => ({ key: "other", label: "Other", n: rest.reduce((s, r) => s + r.n, 0) });

  test("keeps the largest and sums the rest", () => {
    expect(foldTail(rows, 2, (r) => r.n, merge)).toEqual([
      { key: "b", label: "B", n: 9 },
      { key: "a", label: "A", n: 5 },
      { key: "other", label: "Other", n: 3 },
    ]);
  });

  test("does nothing when everything fits", () => {
    expect(foldTail(rows, 4, (r) => r.n, merge).map((r) => r.key)).toEqual(["b", "a", "d", "c"]);
  });
});
