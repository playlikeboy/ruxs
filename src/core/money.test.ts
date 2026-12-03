import { describe, it, expect } from "bun:test";
import { formatINR, rupeesToPaise, paiseToRupees } from "./money";

describe("money rules", () => {
  it("formats integer paise to INR currency strings", () => {
    expect(formatINR(0)).toBe("₹0");
    expect(formatINR(9000)).toBe("₹90");
    expect(formatINR(9050)).toBe("₹90.50");
    expect(formatINR(12345000)).toBe("₹1,23,450");
    expect(formatINR(12345075)).toBe("₹1,23,450.75");
    expect(formatINR(-50000)).toBe("-₹500");
  });

  it("converts rupees to integer paise without floating point error", () => {
    expect(rupeesToPaise(0)).toBe(0);
    expect(rupeesToPaise(90)).toBe(9000);
    expect(rupeesToPaise(90.5)).toBe(9050);
    expect(rupeesToPaise("90.50")).toBe(9050);
    expect(rupeesToPaise("1234.56")).toBe(123456);
  });

  it("converts paise to rupees", () => {
    expect(paiseToRupees(9000)).toBe(90);
    expect(paiseToRupees(9050)).toBe(90.5);
    expect(paiseToRupees(0)).toBe(0);
  });

  it("never turns non-finite input into money", () => {
    expect(rupeesToPaise(Infinity)).toBe(0);
    expect(rupeesToPaise("Infinity")).toBe(0);
    expect(rupeesToPaise(NaN)).toBe(0);
    expect(rupeesToPaise("abc")).toBe(0);
  });
});

describe("rupeesToPaise string parsing", () => {
  it("reads thousands separators and the rupee sign instead of truncating", () => {
    expect(rupeesToPaise("1,250")).toBe(125000);
    expect(rupeesToPaise("₹ 1,23,450.75")).toBe(12345075);
    expect(rupeesToPaise(" 90.5 ")).toBe(9050);
    expect(rupeesToPaise(".5")).toBe(50);
    expect(rupeesToPaise("12.")).toBe(1200);
  });

  it("rounds extra decimals half up at the paisa with integer maths", () => {
    expect(rupeesToPaise("1.005")).toBe(101);
    expect(rupeesToPaise("1.004")).toBe(100);
    expect(rupeesToPaise("0.125")).toBe(13);
  });

  it("keeps the sign and never returns negative zero", () => {
    expect(rupeesToPaise("-12.50")).toBe(-1250);
    expect(Object.is(rupeesToPaise("-0"), 0)).toBe(true);
  });

  it("refuses anything that is not a plain amount", () => {
    expect(rupeesToPaise("12abc")).toBe(0);
    expect(rupeesToPaise("1e3")).toBe(0);
    expect(rupeesToPaise("1.2.3")).toBe(0);
    expect(rupeesToPaise("")).toBe(0);
    expect(rupeesToPaise("-")).toBe(0);
    expect(rupeesToPaise(".")).toBe(0);
  });
});

describe("formatINR", () => {
  it("rounds a stray fraction of a paisa", () => {
    expect(formatINR(9050.4)).toBe("₹90.50");
  });
});
