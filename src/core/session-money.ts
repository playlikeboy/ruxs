/**
 * What a session does to money: what the household is charged or refunded and
 * which provider-ledger entries it posts. Integer paise only; revenue is
 * recognised when a session is delivered, never when it is booked.
 * Pure functions only. Spec: docs/CLASS_PAYMENTS_AND_PAYOUTS.md §5 and §6.
 */
import type { Actor, SessionKind } from "./session-lifecycle";

export interface SessionPolicy {
  /** Days after a session closes before its earning can be paid out. */
  holdDays: number;
  /** Charge the provider's commission on pay-at-session classes too, as a receivable. */
  cashCommission: boolean;
  /** Share of the price kept when a household cancels inside the cutoff (10000 = all of it). */
  lateCancelChargeBps: number;
  /** Share of the price kept when the household misses a prepaid session. */
  noShowChargeBps: number;
  /** Free workshop cancellation until this many hours before its first day. */
  workshopCancelHours: number;
  /** A prepaid session nobody closed is marked attended this long after it ends. */
  autoCompleteHours: number;
  /** Payment gateway cost passed to the provider on prepaid sessions. 0 = RUXs absorbs it. */
  paymentFeeBps: number;
  payoutMinPaise: number;
  payoutCycle: "weekly" | "fortnightly" | "monthly";
}

/** Matches the column defaults in migration 0027. */
export const DEFAULT_SESSION_POLICY: SessionPolicy = {
  holdDays: 3,
  cashCommission: false,
  lateCancelChargeBps: 10000,
  noShowChargeBps: 10000,
  workshopCancelHours: 48,
  autoCompleteHours: 72,
  paymentFeeBps: 0,
  payoutMinPaise: 10000,
  payoutCycle: "weekly",
};

export type LedgerEntryType =
  | "earning"
  | "commission"
  | "payment_fee"
  | "earning_reversal"
  | "commission_reversal"
  | "payment_fee_reversal"
  | "payout"
  | "payout_reversal"
  | "adjustment";

/** An entry to insert. `key` is its idempotency key: the same event can never post twice. */
export interface LedgerDraft {
  type: LedgerEntryType;
  amountPaise: number;
  grossPaise: number;
  rateBps: number | null;
  availableAt: Date;
  key: string;
}

function assertPaise(n: number, what: string) {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${what} must be non-negative integer paise`);
}

function assertBps(n: number, max: number, what: string) {
  if (!Number.isInteger(n) || n < 0 || n > max) throw new Error(`${what} must be 0 to ${max} basis points`);
}

/** `bps` of an amount, rounded down so nobody is charged a fraction extra. */
export function shareOf(amountPaise: number, bps: number): number {
  assertPaise(amountPaise, "Amount");
  assertBps(bps, 10000, "Share");
  return Math.floor((amountPaise * bps) / 10000);
}

export function sessionKey(kind: SessionKind, id: string, part: "earning" | "commission" | "fee", reversal = false): string {
  return `sess:${kind}:${id}:${part}${reversal ? ":rev" : ""}`;
}

/** When an earning recognised at `closedAt` starts counting toward a payout. */
export function holdUntil(closedAt: Date, holdDays: number): Date {
  if (!Number.isInteger(holdDays) || holdDays < 0) throw new Error("Hold must be whole days");
  return new Date(closedAt.getTime() + holdDays * 86_400_000);
}

/** Last instant a household can cancel for a full refund. */
export function freeCancelDeadline(startsAt: Date, cutoffHours: number): Date {
  return new Date(startsAt.getTime() - Math.max(0, cutoffHours) * 3_600_000);
}

export function isLateCancel(startsAt: Date, now: Date, cutoffHours: number): boolean {
  return now.getTime() > freeCancelDeadline(startsAt, cutoffHours).getTime();
}

interface ChargeInput {
  kind: SessionKind;
  id: string;
  pricePaise: number;
  /** RUXs holds the household's money (paid online). */
  prepaid: boolean;
  /** The provider's rate right now; stored on the entry so history never re-prices. */
  commissionBps: number;
  policy: SessionPolicy;
  /** When the session was closed or cancelled. */
  at: Date;
}

export interface MoneyOutcome {
  /** What the household ends up paying RUXs for this session. */
  chargedPaise: number;
  /** What goes back to the household (0 when nothing was prepaid). */
  refundPaise: number;
  entries: LedgerDraft[];
}

/** Earning, commission and fee for `chargedPaise` kept from a prepaid session. */
function earningEntries(i: ChargeInput, chargedPaise: number): LedgerDraft[] {
  if (chargedPaise <= 0) return [];
  assertBps(i.commissionBps, 5000, "Commission");
  assertBps(i.policy.paymentFeeBps, 1000, "Payment fee");
  const availableAt = holdUntil(i.at, i.policy.holdDays);
  const base = { grossPaise: chargedPaise, availableAt };
  const out: LedgerDraft[] = [{ ...base, type: "earning", amountPaise: chargedPaise, rateBps: null, key: sessionKey(i.kind, i.id, "earning") }];
  const commission = shareOf(chargedPaise, i.commissionBps);
  if (commission > 0) out.push({ ...base, type: "commission", amountPaise: -commission, rateBps: i.commissionBps, key: sessionKey(i.kind, i.id, "commission") });
  const fee = shareOf(chargedPaise, i.policy.paymentFeeBps);
  if (fee > 0) out.push({ ...base, type: "payment_fee", amountPaise: -fee, rateBps: i.policy.paymentFeeBps, key: sessionKey(i.kind, i.id, "fee") });
  return out;
}

/**
 * The session happened (or the household missed it). Prepaid: the provider
 * earns what the household is charged. Pay at session: nothing on the ledger
 * here; cash is recorded by `cashCollected`.
 */
export function closeOutcome(i: ChargeInput & { outcome: "attended" | "no_show" }): MoneyOutcome {
  assertPaise(i.pricePaise, "Price");
  if (!i.prepaid) return { chargedPaise: 0, refundPaise: 0, entries: [] };
  const chargedPaise = i.outcome === "attended" ? i.pricePaise : shareOf(i.pricePaise, i.policy.noShowChargeBps);
  return { chargedPaise, refundPaise: i.pricePaise - chargedPaise, entries: earningEntries(i, chargedPaise) };
}

/**
 * A session is cancelled before it starts. Only a household cancelling inside
 * the cutoff pays the late charge; a provider or admin cancel always refunds in full.
 */
export function cancelOutcome(i: ChargeInput & { actor: Actor; startsAt: Date; cutoffHours: number }): MoneyOutcome & { late: boolean } {
  assertPaise(i.pricePaise, "Price");
  const late = i.actor === "household" && isLateCancel(i.startsAt, i.at, i.cutoffHours);
  if (!i.prepaid) return { late, chargedPaise: 0, refundPaise: 0, entries: [] };
  const chargedPaise = late ? shareOf(i.pricePaise, i.policy.lateCancelChargeBps) : 0;
  return { late, chargedPaise, refundPaise: i.pricePaise - chargedPaise, entries: earningEntries(i, chargedPaise) };
}

/**
 * The provider took cash for a pay-at-session class. With the cash-commission
 * policy on, RUXs' fee is posted with no earning beside it: a receivable that
 * is netted from the provider's next payout.
 */
export function cashCollected(i: Omit<ChargeInput, "prepaid">): LedgerDraft[] {
  assertPaise(i.pricePaise, "Price");
  assertBps(i.commissionBps, 5000, "Commission");
  if (!i.policy.cashCommission) return [];
  const commission = shareOf(i.pricePaise, i.commissionBps);
  if (commission <= 0) return [];
  return [{ type: "commission", amountPaise: -commission, grossPaise: i.pricePaise, rateBps: i.commissionBps, availableAt: i.at, key: sessionKey(i.kind, i.id, "commission") }];
}

/**
 * Admin refunds a session after it was closed (a dispute). The provider gives
 * back the refunded share of the earning and gets the same share of the
 * commission and fee back. All reversals count at once, so a session already
 * paid out leaves a negative balance that the next payout nets off.
 * `posted` are the amounts on the ledger for this session, as positive paise.
 */
export function refundAfterClose(i: {
  kind: SessionKind;
  id: string;
  refundPaise: number;
  posted: { earningPaise: number; commissionPaise: number; feePaise: number };
  at: Date;
}): LedgerDraft[] {
  assertPaise(i.refundPaise, "Refund");
  const { earningPaise, commissionPaise, feePaise } = i.posted;
  [earningPaise, commissionPaise, feePaise].forEach((n) => assertPaise(n, "Posted amount"));
  if (i.refundPaise === 0 || earningPaise === 0) return [];
  if (i.refundPaise > earningPaise) throw new Error("Refund is more than the provider earned for this session");
  const full = i.refundPaise === earningPaise;
  // Rounded down: RUXs never returns more fee than it took.
  const part = (n: number) => (full ? n : Math.floor((n * i.refundPaise) / earningPaise));
  const base = { grossPaise: i.refundPaise, rateBps: null, availableAt: i.at };
  const out: LedgerDraft[] = [{ ...base, type: "earning_reversal", amountPaise: -i.refundPaise, key: sessionKey(i.kind, i.id, "earning", true) }];
  if (part(commissionPaise) > 0) out.push({ ...base, type: "commission_reversal", amountPaise: part(commissionPaise), key: sessionKey(i.kind, i.id, "commission", true) });
  if (part(feePaise) > 0) out.push({ ...base, type: "payment_fee_reversal", amountPaise: part(feePaise), key: sessionKey(i.kind, i.id, "fee", true) });
  return out;
}

/**
 * What a household is told before it cancels: the free-cancellation deadline
 * and, when that has passed, what a prepaid session keeps and returns.
 */
export function cancelPreview(i: { startsAt: Date; now: Date; cutoffHours: number; prepaid: boolean; pricePaise: number; lateCancelChargeBps: number }): { late: boolean; freeUntil: Date; chargedPaise: number; refundPaise: number } {
  assertPaise(i.pricePaise, "Price");
  const late = isLateCancel(i.startsAt, i.now, i.cutoffHours);
  const chargedPaise = i.prepaid && late ? shareOf(i.pricePaise, i.lateCancelChargeBps) : 0;
  return { late, freeUntil: freeCancelDeadline(i.startsAt, i.cutoffHours), chargedPaise, refundPaise: i.prepaid ? i.pricePaise - chargedPaise : 0 };
}

/** Net effect of a set of drafts on the provider's balance. */
export function netOf(entries: { amountPaise: number }[]): number {
  return entries.reduce((sum, e) => sum + e.amountPaise, 0);
}
