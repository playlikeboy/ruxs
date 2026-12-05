import { describe, expect, test } from "bun:test";
import { VENDOR_TYPES } from "@/core/vendor-types";
import { merchantFlavour } from "./merchant-view";

describe("merchantFlavour", () => {
  test("plan vendors see plans and one-time orders, billed monthly", () => {
    for (const t of ["tiffin", "water", "milk", "store"] as const) {
      const f = merchantFlavour(t);
      expect(f.kinds).toEqual(["plan", "order"]);
      expect(f.payMethods).toContain("monthly_bill");
      expect(f.hasPlans).toBe(true);
    }
  });

  test("gift studios and kids kit stores have one-time orders only", () => {
    for (const t of ["gifts", "kids_products"] as const) {
      const f = merchantFlavour(t);
      expect(f.kinds).toEqual(["order"]);
      expect(f.hasPlans).toBe(false);
      expect(f.payMethods).not.toContain("monthly_bill");
      expect(f.funnel).toEqual(["Placed", "Accepted", "Delivered"]);
    }
  });

  test("service vendors see bookings; kids providers also see workshops", () => {
    expect(merchantFlavour("physio")).toMatchObject({ kinds: ["booking"], orders: "Bookings", payMethods: ["online", "pay_at_session"] });
    expect(merchantFlavour("kids_stem")).toMatchObject({ kinds: ["booking", "workshop"], funnel: ["Requested", "Confirmed", "Attended"] });
    expect(merchantFlavour("kids").kinds).toEqual(["booking", "workshop"]);
  });

  test("every vendor type has a flavour with its own words", () => {
    for (const t of VENDOR_TYPES) {
      const f = merchantFlavour(t);
      expect(f.kinds.length).toBeGreaterThan(0);
      expect(f.customers.length).toBeGreaterThan(0);
      expect(f.items.length).toBeGreaterThan(0);
    }
  });
});
