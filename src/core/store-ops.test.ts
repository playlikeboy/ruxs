import { describe, expect, it } from "bun:test";
import { canTransitionStoreOrder } from "./store";
import {
  codRisk,
  codRiskReason,
  istDayRange,
  parseDay,
  parseOrderSort,
  parsePaymentMode,
  STORE_BULK_FROM,
  STORE_BULK_STATUSES,
  storeOrderWait,
  waitLabel,
  type StoreOrderClock,
} from "./store-ops";

const at = (iso: string) => new Date(iso);
const clock = (over: Partial<StoreOrderClock>): StoreOrderClock => ({
  status: "placed",
  createdAt: at("2026-11-01T04:00:00Z"),
  placedAt: at("2026-11-01T04:00:00Z"),
  packedAt: null,
  shippedAt: null,
  etaMaxDays: null,
  ...over,
});

describe("storeOrderWait", () => {
  it("is ok in the first half of the dispatch promise", () => {
    const w = storeOrderWait(clock({}), 2, at("2026-11-01T20:00:00Z"));
    expect(w).toMatchObject({ level: "ok", hours: 16, step: "pack" });
    expect(w?.dueBy.toISOString()).toBe("2026-11-03T04:00:00.000Z");
  });

  it("is due past half and late past the whole promise", () => {
    expect(storeOrderWait(clock({}), 2, at("2026-11-02T05:00:00Z"))?.level).toBe("due");
    expect(storeOrderWait(clock({}), 2, at("2026-11-03T04:00:01Z"))?.level).toBe("late");
  });

  it("keeps a packed order on the same dispatch clock", () => {
    const w = storeOrderWait(clock({ status: "packed", packedAt: at("2026-11-01T10:00:00Z") }), 1, at("2026-11-02T05:00:00Z"));
    expect(w).toMatchObject({ level: "late", step: "dispatch", hours: 25 });
  });

  it("measures delivery from dispatch against the order's own estimate", () => {
    const o = clock({ status: "out_for_delivery", shippedAt: at("2026-11-02T04:00:00Z"), etaMaxDays: 4 });
    expect(storeOrderWait(o, 1, at("2026-11-03T04:00:00Z"))).toMatchObject({ level: "ok", step: "deliver", hours: 24 });
    expect(storeOrderWait(o, 1, at("2026-11-05T04:00:00Z"))?.level).toBe("due");
    expect(storeOrderWait(o, 1, at("2026-11-06T05:00:00Z"))?.level).toBe("late");
  });

  it("falls back to 7 days when the order has no estimate", () => {
    const o = clock({ status: "out_for_delivery", shippedAt: at("2026-11-02T04:00:00Z") });
    expect(storeOrderWait(o, 1, at("2026-11-08T04:00:00Z"))?.level).toBe("due");
    expect(storeOrderWait(o, 1, at("2026-11-09T05:00:00Z"))?.level).toBe("late");
  });

  it("treats a zero-day dispatch setting as one day", () => {
    expect(storeOrderWait(clock({}), 0, at("2026-11-01T10:00:00Z"))?.level).toBe("ok");
  });

  it("has no clock for finished, cancelled or unpaid orders", () => {
    for (const status of ["awaiting_payment", "delivered", "cancelled", "returned"] as const) {
      expect(storeOrderWait(clock({ status }), 1, at("2026-12-01T00:00:00Z"))).toBeNull();
    }
  });

  it("never reports negative time", () => {
    expect(storeOrderWait(clock({}), 1, at("2026-10-31T00:00:00Z"))).toMatchObject({ hours: 0, level: "ok" });
  });
});

describe("waitLabel", () => {
  it("reads as hours, then days", () => {
    expect(waitLabel(0)).toBe("under 1 h");
    expect(waitLabel(5)).toBe("5 h");
    expect(waitLabel(24)).toBe("1 d");
    expect(waitLabel(54)).toBe("2 d 6 h");
    expect(waitLabel(24 * 9 + 3)).toBe("9 d");
  });
});

describe("codRisk", () => {
  it("is none for a clean record", () => {
    expect(codRisk({ delivered: 4, refused: 0, cancelled: 1 })).toBe("none");
    expect(codRisk({ delivered: 0, refused: 0, cancelled: 0 })).toBe("none");
  });

  it("is watch after one refusal or three cancellations", () => {
    expect(codRisk({ delivered: 5, refused: 1, cancelled: 0 })).toBe("watch");
    expect(codRisk({ delivered: 2, refused: 0, cancelled: 3 })).toBe("watch");
  });

  it("is high when two or more refusals are at least half of finished COD orders", () => {
    expect(codRisk({ delivered: 2, refused: 2, cancelled: 0 })).toBe("high");
    expect(codRisk({ delivered: 0, refused: 2, cancelled: 0 })).toBe("high");
    expect(codRisk({ delivered: 5, refused: 2, cancelled: 0 })).toBe("watch");
  });

  it("explains itself with the counts", () => {
    expect(codRiskReason({ delivered: 1, refused: 2, cancelled: 1 })).toBe(
      "2 COD parcels came back undelivered, 1 COD order cancelled before dispatch, 1 COD order delivered"
    );
    expect(codRiskReason({ delivered: 3, refused: 0, cancelled: 0 })).toBe("3 COD orders delivered");
  });
});

describe("order list filters", () => {
  it("parses sort and payment mode with safe defaults", () => {
    expect(parseOrderSort("oldest")).toBe("oldest");
    expect(parseOrderSort(["total_high", "x"])).toBe("total_high");
    expect(parseOrderSort("drop table")).toBe("newest");
    expect(parsePaymentMode("cod")).toBe("cod");
    expect(parsePaymentMode("upi")).toBe("all");
    expect(parsePaymentMode(undefined)).toBe("all");
  });

  it("accepts only real calendar days", () => {
    expect(parseDay("2026-11-05")).toBe("2026-11-05");
    expect(parseDay("2026-02-30")).toBe("");
    expect(parseDay("05-11-2026")).toBe("");
    expect(parseDay(undefined)).toBe("");
  });

  it("turns India-time days into instants, end exclusive", () => {
    const r = istDayRange("2026-11-05", "2026-11-06");
    expect(r.start?.toISOString()).toBe("2026-11-04T18:30:00.000Z");
    expect(r.end?.toISOString()).toBe("2026-11-06T18:30:00.000Z");
  });

  it("swaps a reversed range and allows open ends", () => {
    expect(istDayRange("2026-11-06", "2026-11-05").start?.toISOString()).toBe("2026-11-04T18:30:00.000Z");
    expect(istDayRange("", "2026-11-05")).toEqual({ start: null, end: new Date("2026-11-05T18:30:00.000Z") });
    expect(istDayRange("", "")).toEqual({ start: null, end: null });
  });
});

describe("bulk status moves", () => {
  it("only offers moves the status machine allows an admin", () => {
    for (const to of STORE_BULK_STATUSES) {
      expect(canTransitionStoreOrder(STORE_BULK_FROM[to], to, "admin")).toBe(true);
    }
  });

  it("never includes cancel, return or refund", () => {
    expect(STORE_BULK_STATUSES as readonly string[]).not.toContain("cancelled");
    expect(STORE_BULK_STATUSES as readonly string[]).not.toContain("returned");
  });
});
