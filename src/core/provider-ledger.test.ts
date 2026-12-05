import { describe, it, expect } from "bun:test";
import {
  batchLineAmount,
  batchLineBreakdown,
  batchStatus,
  buildStatement,
  canPayoutMove,
  countsBy,
  isOpenPayout,
  payableBy,
  periodCutoff,
  providerBalance,
  settlementState,
  statementWindow,
  suggestedPeriod,
  validatePeriod,
  type LedgerEntry,
} from "./provider-ledger";
import { closeOutcome, DEFAULT_SESSION_POLICY, refundAfterClose } from "./session-money";
import { istDateTime } from "./time";

const day = (d: string, t = "12:00") => istDateTime(d, t);
const NONE = { settledPaise: 0, feePaise: 0, pendingPaise: 0 };

/** An entry posted on `created`, available on `available` (default: at once). */
function entry(type: string, amountPaise: number, created: string, available?: string, source = "s1"): LedgerEntry {
  return { type, amountPaise, createdAt: day(created), availableAt: day(available ?? created), sourceKind: type.startsWith("payout") ? "payout" : type === "adjustment" ? "manual" : "kids_booking", sourceId: source };
}

/** A prepaid session of ₹500 at 10% closed on `created`, held 3 days. */
function session(created: string, available: string, source: string): LedgerEntry[] {
  return [entry("earning", 50000, created, available, source), entry("commission", -5000, created, available, source)];
}

describe("providerBalance", () => {
  it("holds earnings until their hold ends, with their commission", () => {
    const entries = session("2026-12-01", "2026-12-04", "a");
    const held = providerBalance({ collections: NONE, entries, reservedPaise: 0, now: day("2026-12-02") });
    expect(held).toMatchObject({ balancePaise: 45000, onHoldPaise: 45000, availablePaise: 0, owedPaise: 0, earnedPaise: 50000, commissionPaise: 5000 });
    const free = providerBalance({ collections: NONE, entries, reservedPaise: 0, now: day("2026-12-04") });
    expect(free).toMatchObject({ balancePaise: 45000, onHoldPaise: 0, availablePaise: 45000 });
  });

  it("adds order and bill collections and keeps the old field names", () => {
    const b = providerBalance({ collections: { settledPaise: 50000, feePaise: 1000, pendingPaise: 9000 }, entries: [entry("payout", -10000, "2026-12-01")], reservedPaise: 5000, now: day("2026-12-05") });
    expect(b).toMatchObject({ settledPaise: 50000, feePaise: 1000, pendingPaise: 9000, withdrawnPaise: 10000, requestedPaise: 5000, availablePaise: 34000, balancePaise: 39000 });
  });

  it("a cash-commission receivable makes the balance negative and nothing available", () => {
    const b = providerBalance({ collections: NONE, entries: [entry("commission", -4990, "2026-12-01")], reservedPaise: 0, now: day("2026-12-02") });
    expect(b).toMatchObject({ balancePaise: -4990, availablePaise: 0, owedPaise: 4990, onHoldPaise: 0 });
  });

  it("nets a receivable against later earnings (negative balance carries forward)", () => {
    const entries = [entry("commission", -4990, "2026-12-01", undefined, "cash"), ...session("2026-12-02", "2026-12-05", "online")];
    expect(providerBalance({ collections: NONE, entries, reservedPaise: 0, now: day("2026-12-03") })).toMatchObject({ availablePaise: 0, owedPaise: 4990, onHoldPaise: 45000 });
    expect(providerBalance({ collections: NONE, entries, reservedPaise: 0, now: day("2026-12-06") })).toMatchObject({ availablePaise: 40010, owedPaise: 0, balancePaise: 40010 });
  });

  it("a refund after payout leaves a debt that the next earning repays", () => {
    const first = session("2026-12-01", "2026-12-04", "a");
    const paid = entry("payout", -45000, "2026-12-08");
    const reversal = refundAfterClose({ kind: "kids_booking", id: "a", refundPaise: 50000, posted: { earningPaise: 50000, commissionPaise: 5000, feePaise: 0 }, at: day("2026-12-09") }).map(
      (d): LedgerEntry => ({ type: d.type, amountPaise: d.amountPaise, availableAt: d.availableAt, createdAt: day("2026-12-09"), sourceKind: "kids_booking", sourceId: "a" })
    );
    const afterRefund = providerBalance({ collections: NONE, entries: [...first, paid, ...reversal], reservedPaise: 0, now: day("2026-12-10") });
    expect(afterRefund).toMatchObject({ balancePaise: -45000, owedPaise: 45000, availablePaise: 0, paidOutPaise: 45000, earnedPaise: 0, commissionPaise: 0 });
    const next = session("2026-12-10", "2026-12-13", "b");
    const later = providerBalance({ collections: NONE, entries: [...first, paid, ...reversal, ...next, ...session("2026-12-11", "2026-12-14", "c")], reservedPaise: 0, now: day("2026-12-15") });
    expect(later).toMatchObject({ balancePaise: 45000, availablePaise: 45000, owedPaise: 0 });
  });

  it("an open payout reserves its amount; a reversed payout gives it back", () => {
    const entries = session("2026-12-01", "2026-12-04", "a");
    expect(providerBalance({ collections: NONE, entries, reservedPaise: 45000, now: day("2026-12-05") }).availablePaise).toBe(0);
    const paidThenReversed = [...entries, entry("payout", -45000, "2026-12-06"), entry("payout_reversal", 45000, "2026-12-07")];
    expect(providerBalance({ collections: NONE, entries: paidThenReversed, reservedPaise: 0, now: day("2026-12-08") })).toMatchObject({ availablePaise: 45000, paidOutPaise: 0 });
  });

  it("rejects fractional paise", () => {
    expect(() => providerBalance({ collections: NONE, entries: [entry("earning", 10.5, "2026-12-01")], reservedPaise: 0, now: day("2026-12-02") })).toThrow();
  });
});

describe("what counts by a cutoff", () => {
  const cutoff = periodCutoff("2026-12-06"); // 00:00 IST, Mon 7 Dec

  it("uses IST midnight after the period's last day", () => {
    expect(cutoff.toISOString()).toBe("2026-12-06T18:30:00.000Z");
  });

  it("includes a hold that ends at 23:59 IST on the last day and excludes one ending 00:01 the next", () => {
    expect(countsBy({ type: "earning", amountPaise: 1, createdAt: day("2026-12-03"), availableAt: day("2026-12-06", "23:59") }, cutoff)).toBe(true);
    expect(countsBy({ type: "earning", amountPaise: 1, createdAt: day("2026-12-03"), availableAt: day("2026-12-07", "00:01") }, cutoff)).toBe(false);
  });

  it("keeps a held commission with its earning but counts later clawbacks at once", () => {
    const held = session("2026-12-05", "2026-12-08", "late");
    expect(payableBy(held, cutoff)).toBe(0);
    const clawback = entry("earning_reversal", -30000, "2026-12-09", undefined, "old");
    expect(countsBy(clawback, cutoff)).toBe(true);
    expect(payableBy([...session("2026-12-01", "2026-12-04", "a"), ...held, clawback], cutoff)).toBe(15000);
  });
});

describe("batchLineAmount", () => {
  const cutoff = periodCutoff("2026-12-06");
  const args = { collectionsNetPaise: 0, cutoff, hasOpenPayout: false, minPaise: 10000 };

  it("pays what is payable by the cutoff", () => {
    expect(batchLineAmount({ ...args, entries: [...session("2026-12-01", "2026-12-04", "a"), ...session("2026-12-05", "2026-12-08", "b")] })).toBe(45000);
  });

  it("carries forward anything under the minimum, zero and negative balances", () => {
    expect(batchLineAmount({ ...args, entries: [entry("earning", 9999, "2026-12-01")] })).toBeNull();
    expect(batchLineAmount({ ...args, entries: [entry("earning", 10000, "2026-12-01")] })).toBe(10000);
    expect(batchLineAmount({ ...args, entries: [] })).toBeNull();
    expect(batchLineAmount({ ...args, entries: [entry("commission", -4990, "2026-12-01")] })).toBeNull();
  });

  it("skips a provider who already has an open payout", () => {
    expect(batchLineAmount({ ...args, hasOpenPayout: true, entries: session("2026-12-01", "2026-12-04", "a") })).toBeNull();
  });

  it("is zero the second time: a paid payout is a ledger debit", () => {
    const entries = [...session("2026-12-01", "2026-12-04", "a"), entry("payout", -45000, "2026-12-07")];
    expect(batchLineAmount({ ...args, entries })).toBeNull();
    expect(payableBy(entries, cutoff)).toBe(0);
  });

  it("adds order and bill collections", () => {
    expect(batchLineAmount({ ...args, collectionsNetPaise: 20000, entries: [] })).toBe(20000);
  });
});

describe("payout states", () => {
  it("allows only the documented moves", () => {
    expect(canPayoutMove("draft", "approved")).toBe(true);
    expect(canPayoutMove("draft", "paid")).toBe(false);
    expect(canPayoutMove("approved", "processing")).toBe(true);
    expect(canPayoutMove("approved", "paid")).toBe(true);
    expect(canPayoutMove("processing", "failed")).toBe(true);
    expect(canPayoutMove("requested", "paid")).toBe(true);
    expect(canPayoutMove("requested", "rejected")).toBe(true);
    expect(canPayoutMove("paid", "reversed")).toBe(true);
    expect(canPayoutMove("paid", "paid")).toBe(false);
    expect(canPayoutMove("paid", "failed")).toBe(false);
    for (const end of ["failed", "reversed", "rejected"]) for (const to of ["paid", "approved", "reversed"] as const) expect(canPayoutMove(end, to)).toBe(false);
    expect(canPayoutMove("nonsense", "paid")).toBe(false);
    expect(isOpenPayout("processing")).toBe(true);
    expect(isOpenPayout("paid")).toBe(false);
  });

  it("rolls a batch up from its rows", () => {
    expect(batchStatus(["draft", "draft"])).toBe("draft");
    expect(batchStatus(["approved", "approved"])).toBe("approved");
    expect(batchStatus(["approved", "paid"])).toBe("processing");
    expect(batchStatus(["processing", "paid"])).toBe("processing");
    expect(batchStatus(["paid", "failed", "rejected"])).toBe("paid");
    expect(batchStatus(["failed", "reversed"])).toBe("failed");
    expect(batchStatus(["rejected"])).toBe("cancelled");
    expect(batchStatus([])).toBe("cancelled");
  });
});

describe("periods", () => {
  it("only accepts whole IST days that are over", () => {
    expect(validatePeriod("2026-11-30", "2026-12-06", "2026-12-07")).toBeNull();
    expect(validatePeriod("2026-11-30", "2026-12-07", "2026-12-07")).toMatch(/before today/);
    expect(validatePeriod("2026-12-06", "2026-11-30", "2026-12-07")).toMatch(/end before/);
    expect(validatePeriod("", "2026-12-06", "2026-12-07")).toMatch(/Pick/);
    expect(validatePeriod("2026-13-40", "2026-12-06", "2026-12-07")).toMatch(/real dates/);
  });

  it("suggests the last closed period for each cycle", () => {
    expect(suggestedPeriod("weekly", "2026-12-07")).toEqual({ start: "2026-11-30", end: "2026-12-06" }); // a Monday
    expect(suggestedPeriod("weekly", "2026-12-05")).toEqual({ start: "2026-11-23", end: "2026-11-29" }); // a Saturday
    expect(suggestedPeriod("weekly", "2026-12-06")).toEqual({ start: "2026-11-23", end: "2026-11-29" }); // a Sunday: its own week is not over
    expect(suggestedPeriod("fortnightly", "2026-12-07")).toEqual({ start: "2026-11-23", end: "2026-12-06" });
    expect(suggestedPeriod("monthly", "2026-12-05")).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(suggestedPeriod("monthly", "2027-01-01")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });
});

describe("settlementState", () => {
  const e = { availableAt: day("2026-12-04") };
  it("follows the money", () => {
    expect(settlementState(e, [], day("2026-12-02"))).toBe("on_hold");
    expect(settlementState(e, [], day("2026-12-05"))).toBe("available");
    expect(settlementState(e, [{ status: "approved", cutoffAt: periodCutoff("2026-12-06") }], day("2026-12-08"))).toBe("in_payout");
    expect(settlementState(e, [{ status: "paid", cutoffAt: periodCutoff("2026-12-06") }], day("2026-12-08"))).toBe("paid_out");
    // A payout whose cutoff came before this entry's hold ended did not include it.
    expect(settlementState(e, [{ status: "paid", cutoffAt: periodCutoff("2026-11-29") }], day("2026-12-08"))).toBe("available");
    expect(settlementState(e, [{ status: "failed", cutoffAt: periodCutoff("2026-12-06") }], day("2026-12-08"))).toBe("available");
  });
});

describe("buildStatement", () => {
  const entries: LedgerEntry[] = [
    ...session("2026-11-20", "2026-11-23", "old"),
    entry("payout", -45000, "2026-11-28", undefined, "p0"),
    ...session("2026-12-01", "2026-12-04", "a"),
    ...session("2026-12-02", "2026-12-05", "b"),
    entry("commission", -3000, "2026-12-03", undefined, "cash"),
    entry("adjustment", 2500, "2026-12-04", undefined, "adj"),
    entry("earning_reversal", -50000, "2026-12-05", undefined, "b"),
    entry("commission_reversal", 5000, "2026-12-05", undefined, "b"),
    entry("payout", -40000, "2026-12-06", undefined, "p1"),
    ...session("2026-12-09", "2026-12-12", "next"),
  ];
  const { from, to } = statementWindow("2026-12-01", "2026-12-07");
  const s = buildStatement(entries, from, to);

  it("reconciles: opening + net − paid = closing = every entry before the end", () => {
    expect(s.openingPaise).toBe(0);
    expect(s.totals).toEqual({ sessions: 1, grossPaise: 50000, commissionPaise: 8000, feePaise: 0, adjustmentsPaise: 2500, netPaise: 44500, paidPaise: 40000 });
    expect(s.closingPaise).toBe(4500);
    const before = entries.filter((e) => e.createdAt < to).reduce((n, e) => n + e.amountPaise, 0);
    expect(s.closingPaise).toBe(before);
  });

  it("groups entries per session and flags reversals", () => {
    const b = s.sessions.find((x) => x.sourceId === "b")!;
    expect(b).toMatchObject({ grossPaise: 0, commissionPaise: 0, netPaise: 0, reversed: true });
    const cash = s.sessions.find((x) => x.sourceId === "cash")!;
    expect(cash).toMatchObject({ grossPaise: 0, commissionPaise: 3000, netPaise: -3000 });
    expect(s.adjustments).toHaveLength(1);
    expect(s.payouts.map((p) => p.amountPaise)).toEqual([-40000]);
  });

  it("the next period opens where this one closed", () => {
    const next = statementWindow("2026-12-08", "2026-12-14");
    expect(buildStatement(entries, next.from, next.to).openingPaise).toBe(s.closingPaise);
  });

  it("gives the same numbers every time and for a period split in two", () => {
    expect(buildStatement(entries, from, to)).toEqual(s);
    const a = statementWindow("2026-12-01", "2026-12-03");
    const b = statementWindow("2026-12-04", "2026-12-07");
    const first = buildStatement(entries, a.from, a.to);
    const second = buildStatement(entries, b.from, b.to);
    expect(second.openingPaise).toBe(first.closingPaise);
    expect(second.closingPaise).toBe(s.closingPaise);
  });

  it("puts an entry posted at 00:00 IST in the day that is starting", () => {
    const midnight: LedgerEntry = { type: "earning", amountPaise: 100, createdAt: istDateTime("2026-12-08", "00:00"), availableAt: istDateTime("2026-12-08", "00:00"), sourceKind: "booking", sourceId: "m" };
    expect(buildStatement([midnight], from, to).totals.grossPaise).toBe(0);
    const next = statementWindow("2026-12-08", "2026-12-08");
    expect(buildStatement([midnight], next.from, next.to).totals.grossPaise).toBe(100);
  });

  it("matches the money rules end to end", () => {
    const at = day("2026-12-01");
    const out = closeOutcome({ kind: "booking", id: "x", pricePaise: 79900, prepaid: true, commissionBps: 1250, policy: DEFAULT_SESSION_POLICY, at, outcome: "attended" });
    const posted = out.entries.map((d): LedgerEntry => ({ type: d.type, amountPaise: d.amountPaise, availableAt: d.availableAt, createdAt: at, sourceKind: "booking", sourceId: "x" }));
    const st = buildStatement(posted, from, to);
    expect(st.totals).toMatchObject({ grossPaise: 79900, commissionPaise: 9987, netPaise: 69913 });
  });
});

describe("batchLineBreakdown", () => {
  const periodStart = new Date("2026-11-22T18:30:00Z"); // 00:00 IST, Mon 23 Nov
  const cutoff = periodCutoff("2026-11-29");
  const at = (iso: string) => new Date(iso);
  const entry = (type: string, amountPaise: number, availableAt: string, createdAt: string) => ({ type, amountPaise, availableAt: at(availableAt), createdAt: at(createdAt) });
  const entries = [
    // Cleared the week before, and already paid out.
    entry("earning", 100000, "2026-11-20T05:00:00Z", "2026-11-17T05:00:00Z"),
    entry("commission", -10000, "2026-11-20T05:00:00Z", "2026-11-17T05:00:00Z"),
    entry("payout", -90000, "2026-11-24T05:00:00Z", "2026-11-24T05:00:00Z"),
    // Hold ended inside the period.
    entry("earning", 50000, "2026-11-27T05:00:00Z", "2026-11-24T05:00:00Z"),
    entry("commission", -5000, "2026-11-27T05:00:00Z", "2026-11-24T05:00:00Z"),
    entry("earning", 80000, "2026-11-29T05:00:00Z", "2026-11-26T05:00:00Z"),
    entry("commission", -8000, "2026-11-29T05:00:00Z", "2026-11-26T05:00:00Z"),
    // Closed in the period, but still on hold at the cutoff: next batch.
    entry("earning", 50000, "2026-11-30T05:00:00Z", "2026-11-27T05:00:00Z"),
    entry("commission", -5000, "2026-11-30T05:00:00Z", "2026-11-27T05:00:00Z"),
  ];

  it("counts only sessions whose hold ended in the period, and the parts add up to the amount", () => {
    const amountPaise = payableBy(entries, cutoff);
    expect(amountPaise).toBe(117000);
    const b = batchLineBreakdown({ entries, periodStart, cutoff, draftedAt: at("2026-12-05T10:00:00Z"), amountPaise });
    expect(b).toEqual({ sessions: 2, grossPaise: 130000, feePaise: 13000, otherPaise: 0 });
    expect(b.grossPaise - b.feePaise + b.otherPaise).toBe(amountPaise);
  });

  it("puts collections, carried money and debts in the remainder, and ignores entries posted after drafting", () => {
    const later = [...entries, entry("earning", 70000, "2026-11-28T05:00:00Z", "2026-12-06T05:00:00Z")];
    const b = batchLineBreakdown({ entries: later, periodStart, cutoff, draftedAt: at("2026-12-05T10:00:00Z"), amountPaise: 117000 + 25000 });
    expect(b).toEqual({ sessions: 2, grossPaise: 130000, feePaise: 13000, otherPaise: 25000 });
    const lowered = batchLineBreakdown({ entries, periodStart, cutoff, draftedAt: at("2026-12-05T10:00:00Z"), amountPaise: 67000 });
    expect(lowered.otherPaise).toBe(-50000);
  });
});
