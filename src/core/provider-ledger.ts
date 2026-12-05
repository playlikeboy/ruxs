/**
 * The provider's balance, payout rules and statement, all computed from the
 * insert-only provider ledger (`vendor_ledger_entries`). Integer paise only.
 * amountPaise > 0: RUXs owes the provider. < 0: the provider owes RUXs or was paid.
 * Pure functions only. Spec: docs/CLASS_PAYMENTS_AND_PAYOUTS.md §6, §7 and §9.
 */
import { addDaysIST, istDateTime, weekdayIST } from "./time";
import type { LedgerEntryType } from "./session-money";

export interface LedgerEntry {
  type: LedgerEntryType | string;
  amountPaise: number;
  /** Counts toward a payout from this instant (the hold). */
  availableAt: Date;
  createdAt: Date;
  sourceKind?: string;
  sourceId?: string | null;
  notes?: string | null;
}

/** Online order and bill collections: still computed from payments, not on the ledger. */
export interface Collections {
  settledPaise: number;
  feePaise: number;
  /** Paid online for orders or sessions not delivered yet. */
  pendingPaise: number;
}

export interface ProviderBalance {
  /** Everything RUXs owes the provider, including money still on hold. Negative: the provider owes RUXs. */
  balancePaise: number;
  /** Earnings whose hold has not ended. */
  onHoldPaise: number;
  /** Open payouts (requested, draft, approved, processing). */
  reservedPaise: number;
  /** What a payout could send right now. Never negative. */
  availablePaise: number;
  /** Fees or reversals the provider owes RUXs, netted from the next payout. */
  owedPaise: number;
  earnedPaise: number;
  commissionPaise: number;
  adjustmentsPaise: number;
  paidOutPaise: number;
  // Names the pages used before the ledger existed.
  settledPaise: number;
  feePaise: number;
  pendingPaise: number;
  withdrawnPaise: number;
  requestedPaise: number;
}

function assertInt(n: number, what: string) {
  if (!Number.isSafeInteger(n)) throw new Error(`${what} must be integer paise`);
}

function sumOf(entries: LedgerEntry[], types: string[]): number {
  let total = 0;
  for (const e of entries) if (types.includes(e.type)) total += e.amountPaise;
  return total;
}

/**
 * Does an entry count toward a payout with this cutoff?
 * Credits count once their hold has ended by the cutoff. A debit that was
 * never on hold (a reversal, a payout, a negative adjustment, a cash
 * commission) counts the moment it exists, so money that was clawed back
 * after the cutoff is never paid out. A commission posted with a held earning
 * shares its hold and follows the first rule.
 */
export function countsBy(entry: LedgerEntry, cutoff: Date): boolean {
  if (entry.availableAt.getTime() <= cutoff.getTime()) return true;
  return entry.amountPaise < 0 && entry.availableAt.getTime() <= entry.createdAt.getTime();
}

/** Ledger money that a payout with this cutoff may send, before reservations. Can be negative. */
export function payableBy(entries: LedgerEntry[], cutoff: Date): number {
  let total = 0;
  for (const e of entries) {
    assertInt(e.amountPaise, "Ledger amount");
    if (countsBy(e, cutoff)) total += e.amountPaise;
  }
  return total;
}

export function providerBalance(input: { collections: Collections; entries: LedgerEntry[]; reservedPaise: number; now: Date }): ProviderBalance {
  const { collections: c, entries, reservedPaise, now } = input;
  [c.settledPaise, c.feePaise, c.pendingPaise, reservedPaise].forEach((n) => assertInt(n, "Amount"));
  const collectionsNet = c.settledPaise - c.feePaise;
  const ledger = entries.reduce((s, e) => s + e.amountPaise, 0);
  const payable = collectionsNet + payableBy(entries, now);
  const balancePaise = collectionsNet + ledger;
  const sessionGross = sumOf(entries, ["earning", "earning_reversal"]);
  const sessionFees = 0 - sumOf(entries, ["commission", "commission_reversal", "payment_fee", "payment_fee_reversal"]);
  const paidOutPaise = 0 - sumOf(entries, ["payout", "payout_reversal"]);
  const earnedPaise = c.settledPaise + sessionGross;
  const commissionPaise = c.feePaise + sessionFees;
  return {
    balancePaise,
    onHoldPaise: balancePaise - payable,
    reservedPaise,
    availablePaise: Math.max(0, payable - reservedPaise),
    owedPaise: Math.max(0, -payable),
    earnedPaise,
    commissionPaise,
    adjustmentsPaise: sumOf(entries, ["adjustment"]),
    paidOutPaise,
    settledPaise: earnedPaise,
    feePaise: commissionPaise,
    pendingPaise: c.pendingPaise,
    withdrawnPaise: paidOutPaise,
    requestedPaise: reservedPaise,
  };
}

/* -------------------------------------------------------------------------- */
/* Payouts                                                                    */
/* -------------------------------------------------------------------------- */

export type PayoutStatus = "requested" | "draft" | "approved" | "processing" | "paid" | "failed" | "reversed" | "rejected";

/** Statuses that reserve money: at most one per provider. */
export const OPEN_PAYOUT_STATUSES: PayoutStatus[] = ["requested", "draft", "approved", "processing"];

const NEXT: Record<PayoutStatus, PayoutStatus[]> = {
  requested: ["paid", "rejected"],
  draft: ["approved", "rejected"],
  approved: ["processing", "paid", "failed"],
  processing: ["paid", "failed"],
  paid: ["reversed"],
  failed: [],
  reversed: [],
  rejected: [],
};

export function canPayoutMove(from: string, to: PayoutStatus): boolean {
  return (NEXT[from as PayoutStatus] ?? []).includes(to);
}

export function isOpenPayout(status: string): boolean {
  return (OPEN_PAYOUT_STATUSES as string[]).includes(status);
}

/**
 * How much one provider gets in a batch, or null when nothing should be sent:
 * the balance is below the minimum (it carries forward, negative balances
 * included) or another payout is already open.
 */
export function batchLineAmount(input: { collectionsNetPaise: number; entries: LedgerEntry[]; cutoff: Date; hasOpenPayout: boolean; minPaise: number }): number | null {
  if (input.hasOpenPayout) return null;
  if (!Number.isInteger(input.minPaise) || input.minPaise < 1) throw new Error("Minimum payout must be at least 1 paisa");
  const amount = input.collectionsNetPaise + payableBy(input.entries, input.cutoff);
  return amount >= input.minPaise ? amount : null;
}

/**
 * What one batch line is made of, for the admin reviewing it. "This period" is
 * the sessions whose hold ended inside the batch period; everything else that
 * makes up the amount (money carried in, order and bill collections, refunds,
 * adjustments, what the provider owed) is the remainder, so the three parts
 * always add up to the payout amount. Entries posted after the line was
 * drafted are ignored, so the breakdown of an old batch does not drift.
 */
export function batchLineBreakdown(input: { entries: LedgerEntry[]; periodStart: Date; cutoff: Date; draftedAt: Date; amountPaise: number }): { sessions: number; grossPaise: number; feePaise: number; otherPaise: number } {
  assertInt(input.amountPaise, "Payout amount");
  let sessions = 0;
  let grossPaise = 0;
  let feePaise = 0;
  for (const e of input.entries) {
    if (e.createdAt.getTime() > input.draftedAt.getTime()) continue;
    const at = e.availableAt.getTime();
    if (at <= input.periodStart.getTime() || at > input.cutoff.getTime()) continue;
    if (e.type === "earning") {
      sessions += 1;
      grossPaise += e.amountPaise;
    } else if (e.type === "commission" || e.type === "payment_fee") {
      feePaise -= e.amountPaise;
    }
  }
  return { sessions, grossPaise, feePaise, otherPaise: input.amountPaise - (grossPaise - feePaise) };
}

export type BatchStatus = "draft" | "approved" | "processing" | "paid" | "failed" | "cancelled";

/** A batch's status is a roll-up of its payout rows. */
export function batchStatus(lines: string[]): BatchStatus {
  if (lines.length === 0) return "cancelled";
  if (lines.some((s) => s === "draft")) return "draft";
  if (lines.some((s) => s === "processing")) return "processing";
  if (lines.some((s) => s === "approved")) return lines.some((s) => s === "paid") ? "processing" : "approved";
  if (lines.some((s) => s === "paid")) return "paid";
  return lines.every((s) => s === "rejected") ? "cancelled" : "failed";
}

/** 00:00 IST on the day after `periodEnd`: entries available by then are in the batch. */
export function periodCutoff(periodEnd: string): Date {
  return istDateTime(addDaysIST(periodEnd, 1), "00:00");
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A batch covers whole IST days that are already over. */
export function validatePeriod(periodStart: string, periodEnd: string, today: string): string | null {
  if (!DATE.test(periodStart) || !DATE.test(periodEnd)) return "Pick both dates";
  if (Number.isNaN(Date.parse(periodStart + "T00:00:00Z")) || Number.isNaN(Date.parse(periodEnd + "T00:00:00Z"))) return "Pick real dates";
  if (periodStart > periodEnd) return "The period can't end before it starts";
  if (periodEnd >= today) return "The period must end before today (IST), so the day is complete";
  return null;
}

/** The last closed period for a cycle: Monday to Sunday, the 14 days to last Sunday, or last month. */
export function suggestedPeriod(cycle: "weekly" | "fortnightly" | "monthly", today: string): { start: string; end: string } {
  if (cycle === "monthly") {
    const firstOfThisMonth = today.slice(0, 8) + "01";
    const end = addDaysIST(firstOfThisMonth, -1);
    return { start: end.slice(0, 8) + "01", end };
  }
  const order = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const sinceMonday = order.indexOf(weekdayIST(today));
  const end = addDaysIST(today, -sinceMonday - 1); // last Sunday
  return { start: addDaysIST(end, cycle === "weekly" ? -6 : -13), end };
}

export type SettlementState = "on_hold" | "available" | "in_payout" | "paid_out";

/**
 * Where one session's money is. A payout covers every entry available by its
 * cutoff, so an entry is "paid out" once a paid payout's cutoff has passed it.
 */
export function settlementState(entry: { availableAt: Date }, payouts: { status: string; cutoffAt: Date }[], now: Date): SettlementState {
  const covered = (statuses: string[]) => payouts.some((p) => statuses.includes(p.status) && p.cutoffAt.getTime() >= entry.availableAt.getTime());
  if (covered(["paid"])) return "paid_out";
  if (covered(OPEN_PAYOUT_STATUSES)) return "in_payout";
  return entry.availableAt.getTime() > now.getTime() ? "on_hold" : "available";
}

/* -------------------------------------------------------------------------- */
/* Statement                                                                  */
/* -------------------------------------------------------------------------- */

export interface StatementSession {
  sourceKind: string;
  sourceId: string;
  /** When the first entry for this session was posted. */
  at: Date;
  grossPaise: number;
  commissionPaise: number;
  feePaise: number;
  netPaise: number;
  /** Latest hold end among its entries. */
  availableAt: Date;
  reversed: boolean;
}

export interface Statement {
  openingPaise: number;
  sessions: StatementSession[];
  adjustments: LedgerEntry[];
  payouts: LedgerEntry[];
  totals: {
    sessions: number;
    grossPaise: number;
    commissionPaise: number;
    feePaise: number;
    adjustmentsPaise: number;
    /** gross − commission − fees + adjustments */
    netPaise: number;
    /** Payouts sent, net of reversed ones. */
    paidPaise: number;
  };
  /** opening + net − paid. Always equals the sum of every entry before `to`. */
  closingPaise: number;
}

/**
 * A provider's statement for [from, to), from ledger entries alone, so the
 * same period always gives the same numbers. Entries belong to the period
 * they were posted in.
 */
export function buildStatement(entries: LedgerEntry[], from: Date, to: Date): Statement {
  let openingPaise = 0;
  const bySession = new Map<string, StatementSession>();
  const adjustments: LedgerEntry[] = [];
  const payouts: LedgerEntry[] = [];
  const sorted = [...entries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const e of sorted) {
    assertInt(e.amountPaise, "Ledger amount");
    const t = e.createdAt.getTime();
    if (t >= to.getTime()) continue;
    if (t < from.getTime()) {
      openingPaise += e.amountPaise;
      continue;
    }
    if (e.type === "adjustment") adjustments.push(e);
    else if (e.type === "payout" || e.type === "payout_reversal") payouts.push(e);
    else {
      const key = `${e.sourceKind ?? "manual"}:${e.sourceId ?? ""}`;
      const row =
        bySession.get(key) ??
        ({ sourceKind: e.sourceKind ?? "manual", sourceId: e.sourceId ?? "", at: e.createdAt, grossPaise: 0, commissionPaise: 0, feePaise: 0, netPaise: 0, availableAt: e.availableAt, reversed: false } satisfies StatementSession);
      if (e.type === "earning" || e.type === "earning_reversal") row.grossPaise += e.amountPaise;
      else if (e.type === "commission" || e.type === "commission_reversal") row.commissionPaise -= e.amountPaise;
      else row.feePaise -= e.amountPaise;
      row.netPaise += e.amountPaise;
      if (e.type.endsWith("_reversal")) row.reversed = true;
      if (e.availableAt.getTime() > row.availableAt.getTime()) row.availableAt = e.availableAt;
      bySession.set(key, row);
    }
  }
  const sessions = [...bySession.values()];
  const sum = (pick: (s: StatementSession) => number) => sessions.reduce((n, s) => n + pick(s), 0);
  const adjustmentsPaise = adjustments.reduce((n, e) => n + e.amountPaise, 0);
  const grossPaise = sum((s) => s.grossPaise);
  const commissionPaise = sum((s) => s.commissionPaise);
  const feePaise = sum((s) => s.feePaise);
  const netPaise = grossPaise - commissionPaise - feePaise + adjustmentsPaise;
  const paidPaise = 0 - payouts.reduce((n, e) => n + e.amountPaise, 0);
  return {
    openingPaise,
    sessions,
    adjustments,
    payouts,
    totals: { sessions: sessions.filter((s) => s.grossPaise > 0).length, grossPaise, commissionPaise, feePaise, adjustmentsPaise, netPaise, paidPaise },
    closingPaise: openingPaise + netPaise - paidPaise,
  };
}

/** [00:00 IST on `from`, 00:00 IST on the day after `to`) for a statement's IST dates. */
export function statementWindow(from: string, to: string): { from: Date; to: Date } {
  return { from: istDateTime(from, "00:00"), to: istDateTime(addDaysIST(to, 1), "00:00") };
}
