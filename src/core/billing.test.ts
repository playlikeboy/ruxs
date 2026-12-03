import { describe, it, expect } from "bun:test";
import { computeInvoice, formatInvoiceNumber } from "./billing";

describe("billing rules", () => {
  it("computes monthly invoice opening, charges, payments, and closing balance", () => {
    // Period: October 2026
    const period = "2026-10";

    const entries = [
      // September entries (Opening balance)
      {
        type: "delivery",
        amountPaise: 9000,
        createdAt: new Date("2026-09-28T10:00:00Z"),
      },
      {
        type: "payment",
        amountPaise: -5000,
        createdAt: new Date("2026-09-30T10:00:00Z"),
      },
      // October entries (This month's charges and payments)
      {
        type: "delivery",
        amountPaise: 9000,
        createdAt: new Date("2026-10-05T10:00:00Z"),
      },
      {
        type: "delivery",
        amountPaise: 9000,
        createdAt: new Date("2026-10-06T10:00:00Z"),
      },
      {
        type: "late_fee",
        amountPaise: 4500,
        createdAt: new Date("2026-10-08T10:00:00Z"),
      },
      {
        type: "payment",
        amountPaise: -15000,
        createdAt: new Date("2026-10-15T10:00:00Z"),
      },
      // November entries (Future month - should not affect October invoice)
      {
        type: "delivery",
        amountPaise: 9000,
        createdAt: new Date("2026-11-01T10:00:00Z"),
      },
    ];

    const invoice = computeInvoice(entries, period);

    // Opening = 9000 - 5000 = 4000
    expect(invoice.openingPaise).toBe(4000);

    // Charges in Oct = 9000 + 9000 + 4500 = 22500
    expect(invoice.chargesPaise).toBe(22500);

    // Payments in Oct = 15000
    expect(invoice.paymentsPaise).toBe(15000);

    // Closing = 4000 + 22500 - 15000 = 11500
    expect(invoice.closingPaise).toBe(11500);
  });

  it("formats invoice numbers as RX-YYYYMM-seq", () => {
    expect(formatInvoiceNumber("2026-10", 1)).toBe("RX-202610-001");
    expect(formatInvoiceNumber("2026-10", 42)).toBe("RX-202610-042");
    expect(formatInvoiceNumber("2026-10", 1005)).toBe("RX-202610-1005");
  });
});

describe("billing period edges (IST)", () => {
  const at = (iso: string, amountPaise: number) => ({ type: amountPaise > 0 ? "delivery" : "payment", amountPaise, createdAt: new Date(iso) });

  it("puts an entry at exactly 00:00 IST on the 1st into the new month", () => {
    // 2026-11-01 00:00 IST = 2026-10-31 18:30 UTC
    const entries = [at("2026-10-31T18:29:59.999Z", 100), at("2026-10-31T18:30:00.000Z", 200)];
    expect(computeInvoice(entries, "2026-10")).toEqual({ openingPaise: 0, chargesPaise: 100, paymentsPaise: 0, closingPaise: 100 });
    expect(computeInvoice(entries, "2026-11")).toEqual({ openingPaise: 100, chargesPaise: 200, paymentsPaise: 0, closingPaise: 300 });
  });

  it("rolls December into January and counts a leap day in February", () => {
    const entries = [at("2026-12-31T18:29:00Z", 500), at("2026-12-31T18:31:00Z", -500), at("2028-02-29T12:00:00Z", 700)];
    expect(computeInvoice(entries, "2026-12").closingPaise).toBe(500);
    expect(computeInvoice(entries, "2027-01")).toEqual({ openingPaise: 500, chargesPaise: 0, paymentsPaise: 500, closingPaise: 0 });
    expect(computeInvoice(entries, "2028-02").chargesPaise).toBe(700);
  });

  it("closing always equals the running balance of every entry before month end", () => {
    const entries = [at("2026-09-01T00:00:00Z", 12345), at("2026-10-05T00:00:00Z", -999), at("2026-10-06T00:00:00Z", 4501), at("2026-11-02T00:00:00Z", 77)];
    const inv = computeInvoice(entries, "2026-10");
    expect(inv.closingPaise).toBe(12345 - 999 + 4501);
    expect(Number.isInteger(inv.closingPaise)).toBe(true);
  });
});
