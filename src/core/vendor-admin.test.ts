import { describe, expect, it } from "bun:test";
import { auditActionLabel, canAddDirectly, clampPage, normalizeIndianMobile, parseVendorSort, parseVendorTab, slugify, suggestSlug } from "./vendor-admin";

describe("parseVendorTab", () => {
  it("accepts known tabs and falls back to overview", () => {
    expect(parseVendorTab("orders")).toBe("orders");
    expect(parseVendorTab("danger")).toBe("danger");
    expect(parseVendorTab("nope")).toBe("overview");
    expect(parseVendorTab(undefined)).toBe("overview");
  });
});

describe("parseVendorSort", () => {
  it("defaults to newest", () => {
    expect(parseVendorSort("name")).toBe("name");
    expect(parseVendorSort("; drop table")).toBe("newest");
    expect(parseVendorSort(null)).toBe("newest");
  });
});

describe("clampPage", () => {
  it("keeps the page inside the available range", () => {
    expect(clampPage("3", 5)).toBe(3);
    expect(clampPage("99", 5)).toBe(5);
    expect(clampPage("0", 5)).toBe(1);
    expect(clampPage("-4", 5)).toBe(1);
    expect(clampPage("abc", 5)).toBe(1);
    expect(clampPage(undefined, 0)).toBe(1);
    expect(clampPage(2.9, 4)).toBe(2);
  });
});

describe("slugify", () => {
  it("makes a valid store URL", () => {
    expect(slugify("Maa Annapurna's Rasoi!")).toBe("maa-annapurna-s-rasoi");
    expect(slugify("  --A  B--  ")).toBe("a-b");
    expect(slugify("x".repeat(60))).toHaveLength(40);
    expect(slugify("a".repeat(39) + " b")).toBe("a".repeat(39));
  });
});

describe("suggestSlug", () => {
  it("returns the plain slug when free", () => {
    expect(suggestSlug("Neer 20L", [])).toBe("neer-20l");
  });
  it("tries the area, then numbers", () => {
    expect(suggestSlug("Neer 20L", ["neer-20l"], "Lalpur")).toBe("neer-20l-lalpur");
    expect(suggestSlug("Neer 20L", ["neer-20l", "neer-20l-lalpur"], "Lalpur")).toBe("neer-20l-2");
    expect(suggestSlug("Neer 20L", ["neer-20l", "neer-20l-2"])).toBe("neer-20l-3");
  });
  it("never exceeds 40 characters", () => {
    const long = "a".repeat(40);
    const out = suggestSlug(long, [long], "Ranchi");
    expect(out.length).toBeLessThanOrEqual(40);
    expect(out).not.toBe(long);
    expect(out).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it("gives up on names with no usable characters", () => {
    expect(suggestSlug("!!", [])).toBe("");
  });
});

describe("normalizeIndianMobile", () => {
  it("accepts the common ways people type a number", () => {
    for (const v of ["98765 43210", "098765 43210", "91 98765 43210", "+91 98765-43210", "+919876543210"]) {
      expect(normalizeIndianMobile(v)).toBe("+919876543210");
    }
  });
  it("rejects other input", () => {
    expect(normalizeIndianMobile("12345")).toBeNull();
    expect(normalizeIndianMobile("5876543210")).toBeNull();
    expect(normalizeIndianMobile("")).toBeNull();
  });
});

describe("auditActionLabel", () => {
  it("names known actions and tidies unknown ones", () => {
    expect(auditActionLabel("vendor.suspend")).toBe("Suspended");
    expect(auditActionLabel("vendor.something_new")).toBe("something new");
  });
});

describe("canAddDirectly", () => {
  it("adds only an account that verified its email", () => {
    expect(canAddDirectly({ primaryEmailVerified: true })).toBe(true);
    expect(canAddDirectly({ primaryEmailVerified: false })).toBe(false);
    expect(canAddDirectly({ primaryEmailVerified: null })).toBe(false);
    expect(canAddDirectly({})).toBe(false);
  });
});
