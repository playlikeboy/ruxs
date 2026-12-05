import { describe, it, expect } from "bun:test";
import { DEFAULT_SESSION_POLICY, cancelOutcome, cancelPreview, cashCollected, closeOutcome, freeCancelDeadline, holdUntil, isLateCancel, netOf, refundAfterClose, shareOf, type SessionPolicy } from "./session-money";
import { istDateTime, todayIST } from "./time";

const policy = (over: Partial<SessionPolicy> = {}): SessionPolicy => ({ ...DEFAULT_SESSION_POLICY, ...over });
const AT = istDateTime("2026-12-10", "18:30");
const base = { kind: "kids_booking" as const, id: "b1", pricePaise: 49900, commissionBps: 1000, policy: policy(), at: AT };

describe("shareOf", () => {
  it("rounds down in integer paise and rejects floats", () => {
    expect(shareOf(999, 250)).toBe(24);
    expect(shareOf(49900, 10000)).toBe(49900);
    expect(shareOf(0, 5000)).toBe(0);
    expect(() => shareOf(100.5, 100)).toThrow();
    expect(() => shareOf(100, 10001)).toThrow();
    expect(() => shareOf(-1, 100)).toThrow();
  });
});

describe("closing a session", () => {
  it("prepaid and attended: the provider earns the price, RUXs its fee, both held", () => {
    const out = closeOutcome({ ...base, prepaid: true, outcome: "attended" });
    expect(out.chargedPaise).toBe(49900);
    expect(out.refundPaise).toBe(0);
    expect(out.entries.map((e) => [e.type, e.amountPaise, e.key])).toEqual([
      ["earning", 49900, "sess:kids_booking:b1:earning"],
      ["commission", -4990, "sess:kids_booking:b1:commission"],
    ]);
    expect(netOf(out.entries)).toBe(44910);
    expect(out.entries.every((e) => e.availableAt.getTime() === AT.getTime() + 3 * 86_400_000)).toBe(true);
    expect(out.entries[1]!.rateBps).toBe(1000);
  });

  it("pay at session: nothing is posted, whatever the outcome", () => {
    expect(closeOutcome({ ...base, prepaid: false, outcome: "attended" })).toEqual({ chargedPaise: 0, refundPaise: 0, entries: [] });
    expect(closeOutcome({ ...base, prepaid: false, outcome: "no_show" }).entries).toEqual([]);
  });

  it("no commission entry at 0% and a fee entry only when the pass-through is on", () => {
    expect(closeOutcome({ ...base, commissionBps: 0, prepaid: true, outcome: "attended" }).entries.map((e) => e.type)).toEqual(["earning"]);
    const withFee = closeOutcome({ ...base, policy: policy({ paymentFeeBps: 200 }), prepaid: true, outcome: "attended" });
    expect(withFee.entries.map((e) => [e.type, e.amountPaise])).toEqual([["earning", 49900], ["commission", -4990], ["payment_fee", -998]]);
  });

  it("no-show: charges the configured share and refunds the rest", () => {
    const full = closeOutcome({ ...base, prepaid: true, outcome: "no_show" });
    expect([full.chargedPaise, full.refundPaise]).toEqual([49900, 0]);
    const half = closeOutcome({ ...base, policy: policy({ noShowChargeBps: 5000 }), prepaid: true, outcome: "no_show" });
    expect([half.chargedPaise, half.refundPaise]).toEqual([24950, 24950]);
    expect(half.entries.map((e) => e.amountPaise)).toEqual([24950, -2495]);
    const none = closeOutcome({ ...base, policy: policy({ noShowChargeBps: 0 }), prepaid: true, outcome: "no_show" });
    expect([none.chargedPaise, none.refundPaise, none.entries.length]).toEqual([0, 49900, 0]);
  });

  it("charged + refunded always equals the price, even on odd paise", () => {
    for (const price of [1, 33, 999, 12345]) {
      for (const bps of [0, 1, 3333, 9999, 10000]) {
        const out = closeOutcome({ ...base, pricePaise: price, policy: policy({ noShowChargeBps: bps }), prepaid: true, outcome: "no_show" });
        expect(out.chargedPaise + out.refundPaise).toBe(price);
      }
    }
  });

  it("a zero hold makes the earning available at once", () => {
    const out = closeOutcome({ ...base, policy: policy({ holdDays: 0 }), prepaid: true, outcome: "attended" });
    expect(out.entries[0]!.availableAt.getTime()).toBe(AT.getTime());
  });
});

describe("cancelling", () => {
  const startsAt = istDateTime("2026-12-11", "07:00");
  const cancel = (over: Partial<Parameters<typeof cancelOutcome>[0]> = {}) => cancelOutcome({ ...base, prepaid: true, actor: "household", startsAt, cutoffHours: 3, ...over });

  it("is free up to and including the cutoff instant, late one millisecond after", () => {
    const deadline = freeCancelDeadline(startsAt, 3);
    expect(deadline.toISOString()).toBe(istDateTime("2026-12-11", "04:00").toISOString());
    expect(isLateCancel(startsAt, deadline, 3)).toBe(false);
    expect(isLateCancel(startsAt, new Date(deadline.getTime() + 1), 3)).toBe(true);
    expect(cancel({ at: deadline })).toMatchObject({ late: false, chargedPaise: 0, refundPaise: 49900, entries: [] });
  });

  it("household inside the cutoff pays the late charge; the provider earns it", () => {
    const late = cancel({ at: istDateTime("2026-12-11", "05:00") });
    expect(late).toMatchObject({ late: true, chargedPaise: 49900, refundPaise: 0 });
    expect(late.entries.map((e) => e.type)).toEqual(["earning", "commission"]);
    const lenient = cancel({ at: istDateTime("2026-12-11", "05:00"), policy: policy({ lateCancelChargeBps: 2500 }) });
    expect([lenient.chargedPaise, lenient.refundPaise]).toEqual([12475, 37425]);
  });

  it("a provider or admin cancel always refunds in full, however late", () => {
    for (const actor of ["provider", "admin"] as const) {
      expect(cancel({ actor, at: istDateTime("2026-12-11", "06:59") })).toMatchObject({ late: false, chargedPaise: 0, refundPaise: 49900, entries: [] });
    }
  });

  it("pay at session: late or not, nothing moves", () => {
    expect(cancel({ prepaid: false, at: istDateTime("2026-12-11", "06:00") })).toMatchObject({ late: true, chargedPaise: 0, refundPaise: 0, entries: [] });
  });

  it("a workshop's cutoff counts back from 00:00 IST on its first day", () => {
    const firstDay = istDateTime("2026-12-20", "00:00");
    expect(todayIST(freeCancelDeadline(firstDay, 48))).toBe("2026-12-18");
    expect(isLateCancel(firstDay, istDateTime("2026-12-17", "23:59"), 48)).toBe(false);
    expect(isLateCancel(firstDay, istDateTime("2026-12-18", "00:01"), 48)).toBe(true);
  });
});

describe("cash collected at the session", () => {
  it("posts nothing unless the cash-commission policy is on", () => {
    expect(cashCollected(base)).toEqual([]);
  });

  it("posts the fee alone as a receivable, available at once", () => {
    const [entry, ...rest] = cashCollected({ ...base, policy: policy({ cashCommission: true }) });
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({ type: "commission", amountPaise: -4990, grossPaise: 49900, rateBps: 1000, key: "sess:kids_booking:b1:commission" });
    expect(entry!.availableAt.getTime()).toBe(AT.getTime());
    expect(cashCollected({ ...base, commissionBps: 0, policy: policy({ cashCommission: true }) })).toEqual([]);
  });
});

describe("refund after a session was closed", () => {
  const posted = { earningPaise: 49900, commissionPaise: 4990, feePaise: 998 };

  it("a full refund reverses exactly what was posted", () => {
    const entries = refundAfterClose({ kind: "booking", id: "b9", refundPaise: 49900, posted, at: AT });
    expect(entries.map((e) => [e.type, e.amountPaise, e.key])).toEqual([
      ["earning_reversal", -49900, "sess:booking:b9:earning:rev"],
      ["commission_reversal", 4990, "sess:booking:b9:commission:rev"],
      ["payment_fee_reversal", 998, "sess:booking:b9:fee:rev"],
    ]);
    expect(netOf(entries)).toBe(-(49900 - 4990 - 998));
  });

  it("a partial refund returns the same share of the fee, rounded down", () => {
    const entries = refundAfterClose({ kind: "booking", id: "b9", refundPaise: 10001, posted: { ...posted, feePaise: 0 }, at: AT });
    expect(entries.map((e) => e.amountPaise)).toEqual([-10001, 1000]); // floor(4990 × 10001 / 49900)
  });

  it("never refunds more than was earned, and does nothing for nothing", () => {
    expect(() => refundAfterClose({ kind: "booking", id: "b9", refundPaise: 49901, posted, at: AT })).toThrow();
    expect(refundAfterClose({ kind: "booking", id: "b9", refundPaise: 0, posted, at: AT })).toEqual([]);
    expect(refundAfterClose({ kind: "booking", id: "b9", refundPaise: 100, posted: { earningPaise: 0, commissionPaise: 0, feePaise: 0 }, at: AT })).toEqual([]);
  });
});

describe("holdUntil", () => {
  it("adds whole days and rejects fractions", () => {
    expect(holdUntil(AT, 3).getTime() - AT.getTime()).toBe(3 * 86_400_000);
    expect(() => holdUntil(AT, 1.5)).toThrow();
  });
});

describe("cancelPreview", () => {
  const startsAt = new Date("2026-12-10T10:30:00.000Z"); // 16:00 IST
  const base = { startsAt, cutoffHours: 3, pricePaise: 50000, lateCancelChargeBps: 10000 };

  it("is free up to the cutoff, to the second", () => {
    const atDeadline = cancelPreview({ ...base, now: new Date("2026-12-10T07:30:00.000Z"), prepaid: true });
    expect(atDeadline).toEqual({ late: false, freeUntil: new Date("2026-12-10T07:30:00.000Z"), chargedPaise: 0, refundPaise: 50000 });
    const after = cancelPreview({ ...base, now: new Date("2026-12-10T07:30:01.000Z"), prepaid: true });
    expect(after).toMatchObject({ late: true, chargedPaise: 50000, refundPaise: 0 });
  });

  it("keeps only the configured share when late, and nothing for pay at session", () => {
    const now = new Date("2026-12-10T09:00:00.000Z");
    expect(cancelPreview({ ...base, lateCancelChargeBps: 2500, now, prepaid: true })).toMatchObject({ late: true, chargedPaise: 12500, refundPaise: 37500 });
    expect(cancelPreview({ ...base, now, prepaid: false })).toMatchObject({ late: true, chargedPaise: 0, refundPaise: 0 });
  });

  it("matches what cancelOutcome then charges", () => {
    const now = new Date("2026-12-10T09:00:00.000Z");
    const preview = cancelPreview({ ...base, lateCancelChargeBps: 3333, now, prepaid: true });
    const real = cancelOutcome({ kind: "booking", id: "b1", pricePaise: 50000, prepaid: true, commissionBps: 1000, policy: { ...DEFAULT_SESSION_POLICY, lateCancelChargeBps: 3333 }, at: now, actor: "household", startsAt, cutoffHours: 3 });
    expect([preview.chargedPaise, preview.refundPaise]).toEqual([real.chargedPaise, real.refundPaise]);
  });
});
