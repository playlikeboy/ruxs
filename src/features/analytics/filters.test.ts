import { describe, expect, test } from "bun:test";
import { ADMIN_PARAM_KEYS, parseAdminFilters, parseMerchantFilters, parseSellerFilters, sellerItemFilterActive, withParams } from "./filters";

const today = "2026-12-05";

describe("analytics filters", () => {
  test("defaults: 30 days, compared with the period before, split by type", () => {
    const f = parseAdminFilters({}, today);
    expect(f.range).toBe("30d");
    expect(f.period).toEqual({ from: "2026-11-06", to: today });
    expect(f.previous).toEqual({ from: "2026-10-07", to: "2026-11-05" });
    expect(f.granularity).toBe("day");
    expect(f.split).toBe("type");
    expect(f.vendor).toBeUndefined();
  });

  test("bad values are dropped, not passed on", () => {
    const f = parseAdminFilters({ range: "forever", g: "hour", type: "robots", pay: "bitcoin", status: "x", hh: "1", split: "y", vendor: "", cmp: "maybe" }, today);
    expect(f.range).toBe("30d");
    expect(f.type).toBeUndefined();
    expect(f.pay).toBeUndefined();
    expect(f.status).toBeUndefined();
    expect(f.hh).toBeUndefined();
    expect(f.vendor).toBeUndefined();
    expect(f.split).toBe("type");
    expect(f.compare).toBe(true);
    expect(parseAdminFilters({ vendor: "x".repeat(500) }, today).vendor).toBeUndefined();
  });

  test("two valid dates make a custom range; one alone does not", () => {
    expect(parseAdminFilters({ range: "7d", from: "2026-10-01", to: "2026-10-31" }, today).period).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(parseAdminFilters({ range: "7d", from: "2026-10-01" }, today).range).toBe("7d");
    expect(parseAdminFilters({ range: "custom" }, today).range).toBe("30d");
    expect(parseAdminFilters({ from: "2026-13-01", to: "2026-10-31" }, today).range).toBe("30d");
  });

  test("compare off loads no previous period; arrays use their first value", () => {
    const f = parseAdminFilters({ cmp: "0", type: ["water", "tiffin"] }, today);
    expect(f.previous).toBeNull();
    expect(f.type).toBe("water");
  });

  test("a grain too fine for the range is coarsened", () => {
    expect(parseSellerFilters({ range: "year", g: "day" }, today).granularity).toBe("week");
    expect(parseSellerFilters({ range: "year" }, today).granularity).toBe("month");
  });

  test("seller and merchant filters", () => {
    const s = parseSellerFilters({ age: "3-5", pay: "cod", status: "delivered", coupon: "yes", state: "Jharkhand" }, today);
    expect(s).toMatchObject({ age: "3-5", pay: "cod", status: "delivered", coupon: "yes", state: "Jharkhand", split: "pay" });
    expect(sellerItemFilterActive(s)).toBe(true);
    expect(sellerItemFilterActive(parseSellerFilters({ pay: "cod" }, today))).toBe(false);
    expect(parseSellerFilters({ pay: "monthly_bill", age: "40" }, today)).toMatchObject({ pay: undefined, age: undefined });
    const m = parseMerchantFilters({ kind: "plan", dow: "7", pay: "monthly_bill", status: "completed" }, today);
    expect(m).toMatchObject({ kind: "plan", dow: "7", pay: "monthly_bill", status: "completed", split: "kind" });
    expect(parseMerchantFilters({ dow: "8", kind: "gift" }, today)).toMatchObject({ dow: undefined, kind: undefined });
  });

  test("withParams keeps known params, drops empties and clears dates on a preset", () => {
    const current = { range: "custom", from: "2026-10-01", to: "2026-10-31", type: "water", junk: "1" };
    expect(withParams(current, { range: "7d" }, ADMIN_PARAM_KEYS)).toBe("?range=7d&type=water");
    expect(withParams(current, { type: undefined }, ADMIN_PARAM_KEYS)).toBe("?range=custom&from=2026-10-01&to=2026-10-31");
    expect(withParams({}, {}, ADMIN_PARAM_KEYS)).toBe("");
  });
});
