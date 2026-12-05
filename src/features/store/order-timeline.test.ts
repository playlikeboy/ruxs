import { describe, expect, it } from "bun:test";
import { buildOrderTimeline, extraCapturedPaise, type OrderTimelineInput } from "./order-timeline";

const at = (iso: string) => new Date(iso);
const base = (over: Partial<OrderTimelineInput["order"]> = {}): OrderTimelineInput => ({
  order: {
    paymentMode: "cod",
    totalPaise: 189700,
    createdAt: at("2026-11-01T04:00:00Z"),
    placedAt: at("2026-11-01T04:00:00Z"),
    packedAt: null,
    shippedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    returnedAt: null,
    cancelReason: null,
    ...over,
  },
  payments: [],
  returnRequest: null,
  audit: [],
  actorNames: { u1: "Asha" },
});

describe("buildOrderTimeline", () => {
  it("starts a COD order with the household placing it", () => {
    const t = buildOrderTimeline(base());
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ title: "Order placed", actor: "Household", detail: "Cash on delivery." });
  });

  it("names the team member behind each status move and shows it once", () => {
    const input = base({ packedAt: at("2026-11-01T06:00:00Z"), shippedAt: at("2026-11-02T06:00:00Z"), deliveredAt: at("2026-11-03T06:00:00Z") });
    input.audit = [
      { id: "a1", actorUserId: "u1", action: "order.status", data: { from: "placed", to: "packed" }, createdAt: at("2026-11-01T06:00:01Z") },
      { id: "a2", actorUserId: "u2", action: "order.status", data: { from: "packed", to: "out_for_delivery" }, createdAt: at("2026-11-02T06:00:01Z") },
      { id: "a3", actorUserId: "u1", action: "order.status", data: { from: "out_for_delivery", to: "delivered" }, createdAt: at("2026-11-03T06:00:01Z") },
    ];
    const t = buildOrderTimeline(input);
    expect(t.map((e) => [e.title, e.actor])).toEqual([
      ["Order placed", "Household"],
      ["Packed", "Asha"],
      ["Sent out for delivery", "Team member"],
      ["Delivered", "Asha"],
    ]);
    expect(t[3]?.detail).toBe("₹1,897 collected in cash.");
  });

  it("works out who cancelled when no team member did", () => {
    const byCustomer = buildOrderTimeline(base({ cancelledAt: at("2026-11-01T05:00:00Z"), cancelReason: "Cancelled by customer" }));
    expect(byCustomer.at(-1)).toMatchObject({ title: "Cancelled", actor: "Household", tone: "bad" });
    const expired = buildOrderTimeline(base({ paymentMode: "online", placedAt: null, cancelledAt: at("2026-11-01T05:00:00Z"), cancelReason: "Payment not completed in time" }));
    expect(expired.map((e) => e.title)).toEqual(["Checkout started", "Cancelled"]);
    expect(expired[1]?.actor).toBe("System");
  });

  it("shows online payments and does not repeat a refund the audit already records", () => {
    const input = base({ paymentMode: "online", cancelledAt: at("2026-11-01T08:00:00Z"), cancelReason: "Item damaged" });
    input.payments = [{ id: "p1", status: "paid", amountPaise: 189700, failureReason: null, refundId: "rfnd_1", paidAt: at("2026-11-01T04:01:00Z"), refundedAt: at("2026-11-01T09:00:00Z"), createdAt: at("2026-11-01T04:00:00Z") }];
    input.audit = [{ id: "a1", actorUserId: "u1", action: "order.refund", data: { refundId: "rfnd_1", amountPaise: 189700, note: null }, createdAt: at("2026-11-01T09:00:01Z") }];
    const titles = buildOrderTimeline(input).map((e) => e.title);
    expect(titles).toContain("Payment of ₹1,897 received");
    expect(titles.filter((x) => x.startsWith("Refund"))).toEqual(["Refund of ₹1,897 sent through Razorpay"]);
  });

  it("still shows a refund that has no audit row", () => {
    const input = base({ paymentMode: "online", cancelledAt: at("2026-11-01T08:00:00Z") });
    input.payments = [{ id: "p1", status: "paid", amountPaise: 5000, failureReason: null, refundId: "rfnd_9", paidAt: at("2026-11-01T04:01:00Z"), refundedAt: at("2026-11-01T09:00:00Z"), createdAt: at("2026-11-01T04:00:00Z") }];
    expect(buildOrderTimeline(input).at(-1)).toMatchObject({ title: "Refund of ₹50 sent", actor: null });
  });

  it("lists forwards, notes and the return in time order", () => {
    const input = base({ packedAt: at("2026-11-01T06:00:00Z"), shippedAt: at("2026-11-02T06:00:00Z"), deliveredAt: at("2026-11-03T06:00:00Z"), returnedAt: at("2026-11-06T06:00:00Z") });
    input.returnRequest = { createdAt: at("2026-11-04T06:00:00Z"), reason: "Pieces missing" };
    input.audit = [
      { id: "f1", actorUserId: "system", action: "order.auto_forward", data: { partnerName: "Ranchi Pack", previousPartnerId: null }, createdAt: at("2026-11-01T04:05:00Z") },
      { id: "n1", actorUserId: "u1", action: "order.note", data: { note: "Customer asked for evening delivery" }, createdAt: at("2026-11-01T05:00:00Z") },
      { id: "r1", actorUserId: "u1", action: "return.approved", data: { note: null }, createdAt: at("2026-11-05T06:00:00Z") },
      { id: "r2", actorUserId: "u1", action: "return.received", data: { restocked: true }, createdAt: at("2026-11-06T06:00:01Z") },
      { id: "r3", actorUserId: "u1", action: "return.refunded", data: { amountPaise: 189700, refundId: null }, createdAt: at("2026-11-07T06:00:00Z") },
    ];
    const t = buildOrderTimeline(input);
    expect(t.map((e) => e.title)).toEqual([
      "Order placed",
      "Forwarded to Ranchi Pack",
      "Internal note",
      "Packed",
      "Sent out for delivery",
      "Delivered",
      "Return requested",
      "Return approved",
      "Returned parcel received",
      "Refund of ₹1,897 recorded as paid back by hand",
    ]);
    expect(t[1]?.actor).toBe("System");
    expect(t[8]).toMatchObject({ actor: "Asha", detail: "Items put back in stock." });
  });

  it("shows a return marked from the order page with its stock choice", () => {
    const input = base({ packedAt: at("2026-11-01T06:00:00Z"), shippedAt: at("2026-11-02T06:00:00Z"), returnedAt: at("2026-11-06T06:00:00Z") });
    input.audit = [{ id: "s1", actorUserId: "u1", action: "order.status", data: { from: "out_for_delivery", to: "returned", restocked: false }, createdAt: at("2026-11-06T06:00:01Z") }];
    expect(buildOrderTimeline(input).at(-1)).toMatchObject({ title: "Marked returned", actor: "Asha", detail: "Stock not changed." });
  });
});

describe("extraCapturedPaise", () => {
  it("is zero for one payment or when the second was refunded", () => {
    expect(extraCapturedPaise(5000, [{ status: "paid", amountPaise: 5000, refundId: null }])).toBe(0);
    expect(extraCapturedPaise(5000, [{ status: "paid", amountPaise: 5000, refundId: null }, { status: "paid", amountPaise: 5000, refundId: "r" }])).toBe(0);
    expect(extraCapturedPaise(5000, [{ status: "failed", amountPaise: 5000, refundId: null }])).toBe(0);
  });

  it("reports the money held beyond the order total", () => {
    expect(extraCapturedPaise(5000, [{ status: "paid", amountPaise: 5000, refundId: null }, { status: "paid", amountPaise: 5000, refundId: null }])).toBe(5000);
  });
});
