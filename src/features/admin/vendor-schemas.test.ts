import { describe, expect, it } from "bun:test";
import { bulkDeleteVendorsSchema, catalogueItemSchema, nameMatches, saveVendorDetailsSchema, vendorStatusChangeSchema } from "./vendor-schemas";

describe("vendorStatusChangeSchema", () => {
  it("needs a reason to suspend or move back to pending, not to activate", () => {
    expect(vendorStatusChangeSchema.safeParse({ vendorId: "v", status: "suspended" }).success).toBe(false);
    expect(vendorStatusChangeSchema.safeParse({ vendorId: "v", status: "suspended", reason: " x " }).success).toBe(false);
    expect(vendorStatusChangeSchema.safeParse({ vendorId: "v", status: "suspended", reason: "Unpaid dues" }).success).toBe(true);
    expect(vendorStatusChangeSchema.safeParse({ vendorId: "v", status: "pending" }).success).toBe(false);
    expect(vendorStatusChangeSchema.safeParse({ vendorId: "v", status: "active" }).success).toBe(true);
  });
});

describe("bulkDeleteVendorsSchema", () => {
  it("only accepts the typed word DELETE", () => {
    expect(bulkDeleteVendorsSchema.safeParse({ vendorIds: ["a"], confirm: "delete" }).success).toBe(false);
    expect(bulkDeleteVendorsSchema.safeParse({ vendorIds: ["a"], confirm: "DELETE" }).success).toBe(true);
    expect(bulkDeleteVendorsSchema.safeParse({ vendorIds: [], confirm: "DELETE" }).success).toBe(false);
  });
});

describe("nameMatches", () => {
  it("ignores case and outer spaces only", () => {
    expect(nameMatches("  neer 20l ", "Neer 20L")).toBe(true);
    expect(nameMatches("neer", "Neer 20L")).toBe(false);
  });
});

describe("catalogueItemSchema", () => {
  it("rejects negative and missing prices", () => {
    const base = { vendorId: "v", kind: "product", itemId: "i", name: "Veg thali", live: true };
    expect(catalogueItemSchema.safeParse({ ...base, priceRupees: -1 }).success).toBe(false);
    expect(catalogueItemSchema.safeParse({ ...base, priceRupees: Number.NaN }).success).toBe(false);
    expect(catalogueItemSchema.safeParse({ ...base, priceRupees: 90.5 }).success).toBe(true);
    expect(catalogueItemSchema.safeParse({ ...base, kind: "coupon", priceRupees: 1 }).success).toBe(false);
  });
});

describe("saveVendorDetailsSchema", () => {
  const base = {
    vendorId: "v",
    name: "Neer 20L",
    phone: "+919876543210",
    upiVpa: "",
    city: "Ranchi",
    area: "Lalpur",
    latitude: null,
    longitude: null,
    serviceRadiusKm: 8,
    deliveryFeeRupees: 0,
    minOrderRupees: 0,
    commissionPercent: 5,
    plan: "free",
    acceptingOrders: true,
    categoryId: "water",
    gstPercent: 0,
    pricesIncludeGst: true,
    discountPercent: 0,
    bookingNoticeMinutes: 120,
    cancelCutoffHours: 3,
    coverUrl: "",
  };
  it("accepts a normal edit", () => {
    expect(saveVendorDetailsSchema.safeParse(base).success).toBe(true);
  });
  it("keeps rates inside what the pricing maths allows", () => {
    expect(saveVendorDetailsSchema.safeParse({ ...base, gstPercent: 29 }).success).toBe(false);
    expect(saveVendorDetailsSchema.safeParse({ ...base, discountPercent: 91 }).success).toBe(false);
    expect(saveVendorDetailsSchema.safeParse({ ...base, commissionPercent: 51 }).success).toBe(false);
  });
  it("blocks unsafe cover links", () => {
    expect(saveVendorDetailsSchema.safeParse({ ...base, coverUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(saveVendorDetailsSchema.safeParse({ ...base, coverUrl: "//evil.example/x.png" }).success).toBe(false);
    expect(saveVendorDetailsSchema.safeParse({ ...base, coverUrl: "https://i.ibb.co/x.png" }).success).toBe(true);
  });
});
