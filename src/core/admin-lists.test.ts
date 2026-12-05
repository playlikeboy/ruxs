import { describe, expect, it } from "bun:test";
import { isStuckOrder, istDayRange, listHref, orderTimeline, pageCount, parseDay, parsePage, pick, ticketHistoryLine } from "./admin-lists";

describe("parsePage", () => {
  it("falls back to 1 for junk", () => {
    for (const raw of [undefined, "", "0", "-3", "abc", "1.5", "2e3", "99999999"]) expect(parsePage(raw)).toBe(1);
  });
  it("reads a positive integer", () => {
    expect(parsePage("7")).toBe(7);
  });
});

describe("pageCount", () => {
  it("has at least one page", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(20, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });
});

describe("parseDay", () => {
  it("accepts real dates only", () => {
    expect(parseDay("2026-12-05")).toBe("2026-12-05");
    expect(parseDay("2026-02-31")).toBeUndefined();
    expect(parseDay("05-12-2026")).toBeUndefined();
    expect(parseDay(undefined)).toBeUndefined();
  });
});

describe("pick", () => {
  it("keeps allowed values", () => {
    expect(pick("cod", ["cod", "online"] as const)).toBe("cod");
    expect(pick("'; drop", ["cod", "online"] as const)).toBe("");
  });
});

describe("istDayRange", () => {
  it("covers whole IST days, end exclusive", () => {
    const { start, end } = istDayRange("2026-12-05", "2026-12-05");
    expect(start!.toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(end!.toISOString()).toBe("2026-12-05T18:30:00.000Z");
  });
  it("leaves an unset side open", () => {
    expect(istDayRange(undefined, "2026-12-05").start).toBeUndefined();
    expect(istDayRange("2026-12-05").end).toBeUndefined();
  });
});

describe("listHref", () => {
  it("drops empty filters and page 1", () => {
    expect(listHref("/admin/orders", { status: "", q: undefined, page: 1 })).toBe("/admin/orders");
    expect(listHref("/admin/orders", { status: "placed", q: "a b", page: 3 })).toBe("/admin/orders?status=placed&q=a+b&page=3");
  });
});

describe("isStuckOrder", () => {
  const now = new Date("2026-12-05T10:00:00+05:30");
  it("flags a new order the store ignored for over 30 minutes", () => {
    expect(isStuckOrder({ status: "placed", createdAt: new Date("2026-12-05T09:20:00+05:30"), deliverOn: "2026-12-05" }, now, "2026-12-05")).toBe(true);
    expect(isStuckOrder({ status: "placed", createdAt: new Date("2026-12-05T09:45:00+05:30"), deliverOn: "2026-12-05" }, now, "2026-12-05")).toBe(false);
  });
  it("flags an open order whose delivery day passed", () => {
    expect(isStuckOrder({ status: "accepted", createdAt: now, deliverOn: "2026-12-04" }, now, "2026-12-05")).toBe(true);
  });
  it("never flags a closed order", () => {
    expect(isStuckOrder({ status: "delivered", createdAt: new Date(0), deliverOn: "2026-01-01" }, now, "2026-12-05")).toBe(false);
  });
});

describe("ticketHistoryLine", () => {
  it("writes who, when in IST and what changed on one line", () => {
    const line = ticketHistoryLine({ at: new Date("2026-12-05T04:30:00Z"), by: "ops@ruxs.in", changes: ["status open → resolved"], note: "Called the store.\nRefund agreed." });
    expect(line.includes("\n")).toBe(false);
    expect(line.startsWith("[5 Dec 2026, 10:00 am · ops@ruxs.in] status open → resolved; Called the store. Refund agreed.")).toBe(true);
  });
});

describe("orderTimeline", () => {
  const t = (hm: string) => new Date(`2026-12-05T${hm}:00+05:30`);
  const base = { status: "placed", createdAt: t("09:00"), updatedAt: t("09:00"), acceptedAt: null, vendorDeliveredAt: null, consumerDeliveredAt: null, deliveredAt: null, cancelReason: null, paymentMode: "cod" };
  it("starts with the order being placed", () => {
    expect(orderTimeline({ order: base }).map((e) => e.title)).toEqual(["Order placed"]);
  });
  it("orders a full delivery by time, delivered last", () => {
    const events = orderTimeline({
      order: { ...base, status: "delivered", acceptedAt: t("09:05"), vendorDeliveredAt: t("10:00"), consumerDeliveredAt: t("10:10"), deliveredAt: t("10:10"), updatedAt: t("10:10") },
    });
    expect(events.map((e) => e.title)).toEqual(["Order placed", "Store accepted", "Store marked delivered", "Household confirmed delivery", "Delivered"]);
  });
  it("shows failed and successful online payments and an admin cancel with its reason", () => {
    const events = orderTimeline({
      order: { ...base, paymentMode: "online", status: "cancelled", updatedAt: t("09:30"), cancelReason: "Cancelled by RUXs support: store closed" },
      payments: [
        { status: "failed", createdAt: t("09:01"), paidAt: null, failureReason: "Card declined" },
        { status: "paid", createdAt: t("09:02"), paidAt: t("09:03"), failureReason: null },
      ],
      adminActions: [{ at: t("09:30"), actor: "ops@ruxs.in", action: "cancelled", reason: "store closed" }],
    });
    expect(events.map((e) => e.title)).toEqual(["Checkout started", "Online payment failed", "Paid online", "Cancelled", "Admin action: cancelled"]);
    expect(events[3]!.detail).toBe("Cancelled by RUXs support: store closed");
    expect(events[4]!.detail).toBe("ops@ruxs.in · store closed");
  });
});
