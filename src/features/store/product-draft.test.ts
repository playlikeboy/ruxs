import { describe, expect, test } from "bun:test";
import { draftDiscountNote, goLiveWarnings, productDraftPayload, validateProductDraft, type ProductDraft } from "./product-draft";
import { storeProductSchema } from "./schemas";

const good: ProductDraft = {
  name: "Solar robot kit",
  slug: "",
  categoryId: "robotics",
  sku: "RS-ROB-001",
  brand: "",
  tagline: "",
  description: "Build a robot.",
  price: "899",
  mrp: "1199.50",
  gstPercent: "18",
  initialStock: "10",
  lowStockAt: "5",
  ageMin: "8",
  ageMax: "",
  skills: "STEM, Motor skills, STEM",
  boxContents: "Motor\nPanel\n\nPanel",
  safetyNotes: "",
  images: ["/img/a.webp"],
  weightGrams: "",
  isFeatured: false,
  isActive: true,
};

describe("validateProductDraft", () => {
  test("a good draft has no errors and its payload passes the server schema", () => {
    expect(validateProductDraft(good, { isNew: true })).toEqual({});
    const payload = productDraftPayload(good, { isNew: true });
    expect(payload.pricePaise).toBe(89900);
    expect(payload.mrpPaise).toBe(119950);
    expect(payload.skills).toEqual(["STEM", "Motor skills"]);
    expect(payload.boxContents).toEqual(["Motor", "Panel"]);
    expect(payload.initialStock).toBe(10);
    expect(storeProductSchema.safeParse(payload).success).toBe(true);
  });

  test("an edit never sends opening stock", () => {
    expect("initialStock" in productDraftPayload(good, { id: "p1", isNew: false })).toBe(false);
  });

  test("price must be plain rupees above zero", () => {
    for (const price of ["", "0", "abc", "12.345", "-5", "1e3"]) {
      expect(validateProductDraft({ ...good, price, mrp: "" }, { isNew: true }).price).toBeTruthy();
    }
    expect(validateProductDraft({ ...good, price: "20000000", mrp: "" }, { isNew: true }).price).toContain("typo");
  });

  test("MRP below the price is refused, equal is fine", () => {
    expect(validateProductDraft({ ...good, mrp: "500" }, { isNew: true }).mrp).toContain("below");
    expect(validateProductDraft({ ...good, mrp: "899" }, { isNew: true }).mrp).toBeUndefined();
    expect(validateProductDraft({ ...good, mrp: "" }, { isNew: true }).mrp).toBeUndefined();
  });

  test("ages are whole numbers 0 to 18 and in order", () => {
    expect(validateProductDraft({ ...good, ageMin: "19" }, { isNew: true }).ageMin).toBeTruthy();
    expect(validateProductDraft({ ...good, ageMin: "3.5" }, { isNew: true }).ageMin).toBeTruthy();
    expect(validateProductDraft({ ...good, ageMin: "8", ageMax: "6" }, { isNew: true }).ageMax).toContain("at least");
    expect(validateProductDraft({ ...good, ageMin: "8", ageMax: "8" }, { isNew: true }).ageMax).toBeUndefined();
  });

  test("SKU, slug, stock and weight formats", () => {
    expect(validateProductDraft({ ...good, sku: "A" }, { isNew: true }).sku).toBeTruthy();
    expect(validateProductDraft({ ...good, sku: "RS 001" }, { isNew: true }).sku).toBeTruthy();
    expect(validateProductDraft({ ...good, slug: "solar--kit" }, { isNew: true }).slug).toBeTruthy();
    expect(validateProductDraft({ ...good, slug: "solar-kit-2" }, { isNew: true }).slug).toBeUndefined();
    expect(validateProductDraft({ ...good, initialStock: "-1" }, { isNew: true }).initialStock).toBeTruthy();
    expect(validateProductDraft({ ...good, initialStock: "-1" }, { isNew: false }).initialStock).toBeUndefined();
    expect(validateProductDraft({ ...good, weightGrams: "0" }, { isNew: true }).weightGrams).toBeTruthy();
    expect(validateProductDraft({ ...good, lowStockAt: "2.5" }, { isNew: true }).lowStockAt).toBeTruthy();
  });

  test("list limits", () => {
    const skills = Array.from({ length: 13 }, (_, i) => `s${i}`).join(",");
    expect(validateProductDraft({ ...good, skills }, { isNew: true }).skills).toBeTruthy();
    expect(validateProductDraft({ ...good, boxContents: "x".repeat(121) }, { isNew: true }).boxContents).toBeTruthy();
  });
});

describe("draftDiscountNote", () => {
  test("whole percent off, rounded down", () => {
    expect(draftDiscountNote({ price: "750", mrp: "1000" })).toBe("Households see 25% off.");
    expect(draftDiscountNote({ price: "899", mrp: "1199.50" })).toBe("Households see 25% off.");
  });
  test("no note without a usable pair", () => {
    expect(draftDiscountNote({ price: "750", mrp: "" })).toBeNull();
    expect(draftDiscountNote({ price: "750", mrp: "500" })).toBeNull();
    expect(draftDiscountNote({ price: "750", mrp: "750" })).toContain("no saving");
  });
});

describe("goLiveWarnings", () => {
  test("only when live", () => {
    expect(goLiveWarnings({ ...good, isActive: false, images: [] }, { stock: 0, categoryHidden: true })).toEqual([]);
    expect(goLiveWarnings({ ...good, images: [] }, { stock: 0, categoryHidden: true })).toHaveLength(3);
    expect(goLiveWarnings(good, { stock: 4, categoryHidden: false })).toEqual([]);
  });
});
