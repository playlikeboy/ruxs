import { describe, it, expect } from "bun:test";
import { isLate, lateCharge } from "./cutoff";
import { istDateTime } from "./time";

describe("cutoff rules", () => {
  it("determines lateness based on tap time vs IST cutoff", () => {
    const serviceDate = "2026-10-14";
    const cutoffAt = "10:00:00";

    // 09:59:59 IST - not late
    const onTime = istDateTime(serviceDate, "09:59:59");
    expect(isLate(onTime, serviceDate, cutoffAt)).toBe(false);

    // Exactly 10:00:00 IST - not late (on time)
    const exact = istDateTime(serviceDate, "10:00:00");
    expect(isLate(exact, serviceDate, cutoffAt)).toBe(false);

    // Launch gate test: A skip at 10:00:01 is late against 10:00:00
    const oneSecondLate = istDateTime(serviceDate, "10:00:01");
    expect(isLate(oneSecondLate, serviceDate, cutoffAt)).toBe(true);
  });

  it("calculates late charges based on late_rule", () => {
    const unitPaise = 9000; // ₹90
    const qty = 2;

    // Free rule: 0 charge
    expect(lateCharge("free", qty, unitPaise)).toEqual({
      refused: false,
      chargePaise: 0,
    });

    // Full rule: 100% charge
    expect(lateCharge("full", qty, unitPaise)).toEqual({
      refused: false,
      chargePaise: 18000,
    });

    // Half rule: 50% charge rounded half up to whole paise
    expect(lateCharge("half", qty, unitPaise)).toEqual({
      refused: false,
      chargePaise: 9000,
    });

    // Half rule with odd paise rounding
    expect(lateCharge("half", 1, 95)).toEqual({
      refused: false,
      chargePaise: 48, // 95 * 0.5 = 47.5 -> rounded half up to 48
    });

    // Locked rule: refused
    expect(lateCharge("locked", qty, unitPaise)).toEqual({
      refused: true,
      chargePaise: 0,
    });
  });
});

describe("cutoff edges", () => {
  it("handles a midnight cutoff and month/year rollover in IST", () => {
    // Cutoff 00:00 on 1 Jan 2027 IST = 2026-12-31 18:30 UTC
    expect(isLate(new Date("2026-12-31T18:30:00.000Z"), "2027-01-01", "00:00")).toBe(false);
    expect(isLate(new Date("2026-12-31T18:30:00.001Z"), "2027-01-01", "00:00")).toBe(true);
  });

  it("handles a late-evening cutoff on a leap day", () => {
    // 23:59 IST on 29 Feb 2028 = 18:29 UTC the same day
    expect(isLate(new Date("2028-02-29T18:29:00.000Z"), "2028-02-29", "23:59")).toBe(false);
    expect(isLate(new Date("2028-02-29T18:29:00.001Z"), "2028-02-29", "23:59")).toBe(true);
  });

  it("rounds an odd half charge up to the whole paisa and keeps integers", () => {
    expect(lateCharge("half", 3, 3333)).toEqual({ refused: false, chargePaise: 5000 }); // 4999.5 → 5000
    expect(lateCharge("half", 1, 1)).toEqual({ refused: false, chargePaise: 1 });
    expect(lateCharge("full", 0, 9000)).toEqual({ refused: false, chargePaise: 0 });
  });
});
