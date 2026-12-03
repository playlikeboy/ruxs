import { describe, expect, it } from "bun:test";
import { VENDOR_TYPES, canUseModule } from "@/core/vendor-types";
import { vendorNav, vendorTabs } from "./vendor-nav-items";

describe("vendorTabs", () => {
  it("only links to tools the vendor type has, so no tab bounces to Calendar", () => {
    for (const type of VENDOR_TYPES) {
      const dead = vendorTabs(type).filter((t) => !canUseModule(type, t.module));
      expect({ type, dead }).toEqual({ type, dead: [] });
    }
  });
});

describe("vendorTabs by role", () => {
  it("never shows a tab the role would get a 404 on", () => {
    for (const type of VENDOR_TYPES) {
      for (const role of ["owner", "staff", "driver"] as const) {
        const allowed = new Set(vendorNav(type, role).flatMap((g) => g.items.map((i) => i.module)));
        const dead = vendorTabs(type, role).filter((t) => !allowed.has(t.module));
        expect({ type, role, dead }).toEqual({ type, role, dead: [] });
      }
    }
  });
});
