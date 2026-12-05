import { describe, expect, it } from "bun:test";
import { adminKidsListingSchema, adminKidsReviewSchema, adminMoveOrderSchema, adminTicketSchema, adminVetProviderSchema } from "./ops-schemas";

describe("adminMoveOrderSchema", () => {
  it("needs a reason to cancel", () => {
    expect(adminMoveOrderSchema.safeParse({ orderId: "o1", to: "cancelled" }).success).toBe(false);
    expect(adminMoveOrderSchema.safeParse({ orderId: "o1", to: "cancelled", reason: "no" }).success).toBe(false);
    expect(adminMoveOrderSchema.safeParse({ orderId: "o1", to: "cancelled", reason: "Store closed today" }).success).toBe(true);
  });
  it("moves forward without one", () => {
    expect(adminMoveOrderSchema.safeParse({ orderId: "o1", to: "delivered" }).success).toBe(true);
  });
  it("never offers statuses an admin must not set by hand", () => {
    for (const to of ["placed", "awaiting_payment", "rejected", "refunded"]) expect(adminMoveOrderSchema.safeParse({ orderId: "o1", to }).success).toBe(false);
  });
});

describe("adminTicketSchema", () => {
  it("accepts a partial change", () => {
    expect(adminTicketSchema.safeParse({ ticketId: "t1", status: "closed" }).success).toBe(true);
    expect(adminTicketSchema.safeParse({ ticketId: "t1", assigneeId: "" }).success).toBe(true);
    expect(adminTicketSchema.safeParse({ ticketId: "t1", status: "deleted" }).success).toBe(false);
  });
});

describe("hide and unpublish need a reason", () => {
  it("kids review", () => {
    expect(adminKidsReviewSchema.safeParse({ reviewId: "r", status: "hidden" }).success).toBe(false);
    expect(adminKidsReviewSchema.safeParse({ reviewId: "r", status: "hidden", reason: "Abusive language" }).success).toBe(true);
    expect(adminKidsReviewSchema.safeParse({ reviewId: "r", status: "published" }).success).toBe(true);
  });
  it("kids listing", () => {
    expect(adminKidsListingSchema.safeParse({ kind: "service", id: "s", live: false }).success).toBe(false);
    expect(adminKidsListingSchema.safeParse({ kind: "workshop", id: "s", live: true }).success).toBe(true);
  });
});

describe("adminVetProviderSchema", () => {
  const base = { vendorId: "v1", safetyReviewStatus: "passed" as const };
  it("approves without notes", () => {
    expect(adminVetProviderSchema.safeParse({ ...base, status: "approved" }).success).toBe(true);
  });
  it("needs written notes to reject, suspend or flag", () => {
    expect(adminVetProviderSchema.safeParse({ ...base, status: "rejected" }).success).toBe(false);
    expect(adminVetProviderSchema.safeParse({ ...base, status: "suspended", safetyNotes: "  " }).success).toBe(false);
    expect(adminVetProviderSchema.safeParse({ vendorId: "v1", status: "approved", safetyReviewStatus: "flagged" }).success).toBe(false);
    expect(adminVetProviderSchema.safeParse({ ...base, status: "rejected", safetyNotes: "ID did not match" }).success).toBe(true);
  });
  it("never defaults the safety review", () => {
    expect(adminVetProviderSchema.safeParse({ vendorId: "v1", status: "approved" }).success).toBe(false);
  });
});
