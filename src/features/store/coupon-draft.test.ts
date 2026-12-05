import { describe, expect, test } from "bun:test";
import { couponDraftProblem, type CouponDraft } from "./coupon-draft";

const now = new Date("2026-12-05T06:00:00Z");
const pct: CouponDraft = { code: "WELCOME10", description: "", kind: "percent", value: "10", minOrder: "", maxDiscount: "", usageLimit: "", perUserLimit: "1", startsAt: "", endsAt: "", isActive: true };
const flat: CouponDraft = { ...pct, code: "FLAT100", kind: "flat", value: "100", minOrder: "499" };

describe("couponDraftProblem", () => {
  test("good coupons pass", () => {
    expect(couponDraftProblem(pct, now)).toBeNull();
    expect(couponDraftProblem(flat, now)).toBeNull();
    expect(couponDraftProblem({ ...pct, value: "12.5", maxDiscount: "200", usageLimit: "100", startsAt: "2026-12-10T00:00", endsAt: "2026-12-31T23:59" }, now)).toBeNull();
  });

  test("code format", () => {
    expect(couponDraftProblem({ ...pct, code: "AB" }, now)).toContain("Code");
    expect(couponDraftProblem({ ...pct, code: "-BAD" }, now)).toContain("Code");
  });

  test("percent is above 0 and at most 100; 100% needs a cap", () => {
    expect(couponDraftProblem({ ...pct, value: "0" }, now)).toBeTruthy();
    expect(couponDraftProblem({ ...pct, value: "101" }, now)).toContain("100%");
    expect(couponDraftProblem({ ...pct, value: "100" }, now)).toContain("free");
    expect(couponDraftProblem({ ...pct, value: "100", maxDiscount: "300" }, now)).toBeNull();
  });

  test("a flat discount needs a minimum order at least as big", () => {
    expect(couponDraftProblem({ ...flat, minOrder: "" }, now)).toContain("minimum order");
    expect(couponDraftProblem({ ...flat, minOrder: "99.99" }, now)).toContain("minimum order");
    expect(couponDraftProblem({ ...flat, minOrder: "100" }, now)).toBeNull();
  });

  test("limits are whole numbers and per-household fits the total", () => {
    expect(couponDraftProblem({ ...pct, usageLimit: "0" }, now)).toContain("Total uses");
    expect(couponDraftProblem({ ...pct, perUserLimit: "1.5" }, now)).toContain("per household");
    expect(couponDraftProblem({ ...pct, usageLimit: "2", perUserLimit: "3" }, now)).toContain("can't be more");
  });

  test("dates: end after start, and a new coupon can't already be over", () => {
    expect(couponDraftProblem({ ...pct, startsAt: "2026-12-10T10:00", endsAt: "2026-12-10T10:00" }, now)).toContain("after the start");
    expect(couponDraftProblem({ ...pct, endsAt: "2026-12-01T10:00" }, now)).toContain("past");
    // Editing an old coupon whose end has passed is still allowed.
    expect(couponDraftProblem({ ...pct, id: "c1", endsAt: "2026-12-01T10:00" }, now)).toBeNull();
  });
});
