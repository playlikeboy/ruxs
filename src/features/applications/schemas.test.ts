import { describe, expect, it } from "bun:test";
import { applicationSchema } from "./schemas";

const base = { businessName: "Rahul Dance Academy", ownerName: "Rahul", phone: "98765 43210", categoryId: "kids", area: "Morabadi", city: "Ranchi" };

describe("applicationSchema", () => {
  it("normalises Indian mobile formats", () => {
    for (const phone of ["9876543210", "09876543210", "+91 98765 43210", "98765-43210", "91 98765 43210", "919876543210"]) {
      expect(applicationSchema.parse({ ...base, phone }).phone).toBe("+919876543210");
    }
  });
  it("rejects bad numbers, filled honeypots and bad emails", () => {
    expect(applicationSchema.safeParse({ ...base, phone: "12345" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...base, website: "http://spam" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...base, email: "nope" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...base, email: "" }).success).toBe(true);
  });
});

describe("applicationUpdateSchema", () => {
  const id = "3f2c1b9e-8f0a-4c3b-9a55-0d6f2f1f7a10";
  it("needs a reason to reject", async () => {
    const { applicationUpdateSchema } = await import("./schemas");
    expect(applicationUpdateSchema.safeParse({ id, status: "rejected" }).success).toBe(false);
    expect(applicationUpdateSchema.safeParse({ id, status: "rejected", reason: "Outside Ranchi" }).success).toBe(true);
    expect(applicationUpdateSchema.safeParse({ id, status: "contacted" }).success).toBe(true);
    expect(applicationUpdateSchema.safeParse({ id, adminNotes: "Called twice" }).success).toBe(true);
  });
  it("refuses an empty update and the approved status", async () => {
    const { applicationUpdateSchema } = await import("./schemas");
    expect(applicationUpdateSchema.safeParse({ id }).success).toBe(false);
    expect(applicationUpdateSchema.safeParse({ id, status: "approved" }).success).toBe(false);
  });
});

describe("canMoveApplication", () => {
  it("lets rejected and called applications be reopened, never approved ones", async () => {
    const { canMoveApplication } = await import("./schemas");
    expect(canMoveApplication("rejected", "new")).toBe(true);
    expect(canMoveApplication("contacted", "new")).toBe(true);
    expect(canMoveApplication("new", "rejected")).toBe(true);
    expect(canMoveApplication("approved", "new")).toBe(false);
    expect(canMoveApplication("approved", "rejected")).toBe(false);
  });
});
