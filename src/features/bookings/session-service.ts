import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, kidsServiceBookings, kidsWorkshopEnrollments, kidsWorkshops, vendors } from "@/db/schema";
import { canTransition, isPrepaid, sessionState, storedOutcome, type Actor, type SessionKind, type SessionSnapshot } from "@/core/session-lifecycle";
import { cancelOutcome, cashCollected, closeOutcome, refundAfterClose, type MoneyOutcome, type SessionPolicy } from "@/core/session-money";
import { addDaysIST, istDateTime } from "@/core/time";
import { getSessionPolicy } from "@/features/payouts/policy";
import { postLedgerEntries, reconcileSessionLedger, sessionPosted, type Tx } from "@/features/payouts/session-ledger";

/**
 * Status and money transitions for every bookable service, in one place:
 * adult sessions, kids classes and workshop seats share the rules in
 * core/session-lifecycle and core/session-money. Each transition is one
 * transaction: a guarded UPDATE (so a race wins once) plus its ledger entries
 * (keyed, so a replay posts nothing). Spec: docs/CLASS_PAYMENTS_AND_PAYOUTS.md.
 *
 * No auth here: callers pass a scope they got from requireUser() /
 * requireVendorAccess() / requireAdmin(), never from user input.
 */

/** Who is asking, and the row filter that proves it is theirs. */
export type Scope = { actor: "household"; userId: string } | { actor: "provider"; vendorId: string; userId: string } | { actor: "admin"; userId: string } | { actor: "system" };

export interface LoadedSession {
  kind: SessionKind;
  id: string;
  number: string;
  vendorId: string;
  householdUserId: string;
  pricePaise: number;
  commissionBps: number;
  /** Free-cancellation window before the start, in hours. */
  cutoffHours: number;
  snapshot: SessionSnapshot;
}

type Reader = Pick<ReturnType<typeof getDb>, "select">;

function fail(error: string) {
  return { ok: false as const, error };
}

const actorId = (scope: Scope) => (scope.actor === "system" ? "system" : scope.userId);

/** Reads one session in the shared shape, or null when it is not in the caller's scope. */
export async function loadSession(db: Reader, kind: SessionKind, id: string, scope: Scope, policy: SessionPolicy): Promise<LoadedSession | null> {
  if (kind === "booking") {
    const [r] = await db
      .select({ b: bookings, commissionBps: vendors.commissionBps, cutoffHours: vendors.cancelCutoffHours })
      .from(bookings)
      .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
      .where(eq(bookings.id, id))
      .limit(1);
    if (!r || !inScope(scope, r.b.vendorId, r.b.userId)) return null;
    const b = r.b;
    return {
      kind,
      id,
      number: b.number,
      vendorId: b.vendorId,
      householdUserId: b.userId,
      pricePaise: b.pricePaise,
      commissionBps: r.commissionBps,
      cutoffHours: r.cutoffHours,
      snapshot: { kind, status: b.status, startsAt: b.startsAt, endsAt: b.endsAt, heldUntil: b.heldUntil, confirmedAt: b.confirmedAt, cancelledBy: b.cancelledBy, paymentMode: b.paymentMode, paymentStatus: b.paymentStatus, collectedAt: b.collectedAt, refundPaise: b.refundPaise },
    };
  }
  if (kind === "kids_booking") {
    const [r] = await db
      .select({ b: kidsServiceBookings, commissionBps: vendors.commissionBps, cutoffHours: vendors.cancelCutoffHours })
      .from(kidsServiceBookings)
      .innerJoin(vendors, eq(kidsServiceBookings.vendorId, vendors.id))
      .where(eq(kidsServiceBookings.id, id))
      .limit(1);
    if (!r || !inScope(scope, r.b.vendorId, r.b.guardianUserId)) return null;
    const b = r.b;
    return {
      kind,
      id,
      number: b.number,
      vendorId: b.vendorId,
      householdUserId: b.guardianUserId,
      pricePaise: b.priceSnapshotPaise + b.materialFeeSnapshotPaise,
      commissionBps: r.commissionBps,
      cutoffHours: r.cutoffHours,
      snapshot: { kind, status: b.bookingStatus, startsAt: b.startsAt, endsAt: b.endsAt, heldUntil: b.heldUntil, confirmedAt: b.confirmedAt, cancelledBy: b.cancelledBy, paymentMode: b.paymentMode, paymentStatus: b.paymentStatus, collectedAt: b.collectedAt, refundPaise: b.refundPaise },
    };
  }
  const [r] = await db
    .select({ e: kidsWorkshopEnrollments, w: kidsWorkshops, commissionBps: vendors.commissionBps })
    .from(kidsWorkshopEnrollments)
    .innerJoin(kidsWorkshops, eq(kidsWorkshopEnrollments.workshopId, kidsWorkshops.id))
    .innerJoin(vendors, eq(kidsWorkshops.vendorId, vendors.id))
    .where(eq(kidsWorkshopEnrollments.id, id))
    .limit(1);
  if (!r || !inScope(scope, r.w.vendorId, r.e.guardianUserId)) return null;
  const e = r.e;
  return {
    kind,
    id,
    number: r.w.title,
    vendorId: r.w.vendorId,
    householdUserId: e.guardianUserId,
    pricePaise: e.priceSnapshotPaise,
    commissionBps: r.commissionBps,
    cutoffHours: policy.workshopCancelHours,
    snapshot: {
      kind,
      status: e.status,
      attendance: e.attendance,
      // A workshop is a run of IST days: it starts at 00:00 on the first and ends at 00:00 after the last.
      startsAt: istDateTime(r.w.startDate, "00:00"),
      endsAt: istDateTime(addDaysIST(r.w.endDate, 1), "00:00"),
      confirmedAt: e.status === "confirmed" || e.attendance ? e.createdAt : null,
      cancelledBy: e.cancelledBy,
      paymentMode: e.paymentMode,
      paymentStatus: e.paymentStatus,
      collectedAt: e.collectedAt,
      refundPaise: e.refundPaise,
    },
  };
}

function inScope(scope: Scope, vendorId: string, householdUserId: string): boolean {
  if (scope.actor === "household") return scope.userId === householdUserId;
  if (scope.actor === "provider") return scope.vendorId === vendorId;
  return true;
}

interface Patch {
  status?: string;
  attendance?: "attended" | "absent";
  paymentStatus?: string;
  refundPaise?: number;
  confirmedAt?: Date;
  closedAt?: Date;
  cancelledAt?: Date;
  cancelledBy?: Actor;
  cancelReason?: string;
  collectedAt?: Date;
}

/**
 * Applies a patch only if the row is still in the state we read (`expected`).
 * Returns false when someone else changed it first.
 */
async function applyPatch(tx: Tx, s: LoadedSession, patch: Patch, now: Date): Promise<boolean> {
  const expected = s.snapshot;
  const money = {
    ...(patch.paymentStatus !== undefined ? { paymentStatus: patch.paymentStatus } : {}),
    ...(patch.refundPaise !== undefined ? { refundPaise: patch.refundPaise } : {}),
    ...(patch.collectedAt ? { collectedAt: patch.collectedAt } : {}),
    ...(patch.cancelledAt ? { cancelledAt: patch.cancelledAt } : {}),
    ...(patch.cancelledBy ? { cancelledBy: patch.cancelledBy } : {}),
    updatedAt: now,
  };
  if (s.kind === "booking") {
    const rows = await tx
      .update(bookings)
      .set({
        ...money,
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.confirmedAt ? { confirmedAt: patch.confirmedAt } : {}),
        ...(patch.closedAt ? { closedAt: patch.closedAt } : {}),
        ...(patch.cancelReason !== undefined ? { cancelReason: patch.cancelReason } : {}),
      })
      .where(and(eq(bookings.id, s.id), eq(bookings.status, expected.status), eq(bookings.paymentStatus, expected.paymentStatus)))
      .returning({ id: bookings.id });
    return rows.length === 1;
  }
  if (s.kind === "kids_booking") {
    const rows = await tx
      .update(kidsServiceBookings)
      .set({
        ...money,
        ...(patch.status ? { bookingStatus: patch.status } : {}),
        ...(patch.confirmedAt ? { confirmedAt: patch.confirmedAt } : {}),
        ...(patch.closedAt ? { closedAt: patch.closedAt } : {}),
        ...(patch.cancelReason !== undefined ? { cancellationReason: patch.cancelReason } : {}),
      })
      .where(and(eq(kidsServiceBookings.id, s.id), eq(kidsServiceBookings.bookingStatus, expected.status), eq(kidsServiceBookings.paymentStatus, expected.paymentStatus)))
      .returning({ id: kidsServiceBookings.id });
    return rows.length === 1;
  }
  const rows = await tx
    .update(kidsWorkshopEnrollments)
    .set({
      ...money,
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.attendance ? { attendance: patch.attendance, attendanceMarkedAt: patch.closedAt ?? now } : {}),
      ...(patch.cancelReason !== undefined ? { cancellationReason: patch.cancelReason } : {}),
    })
    .where(
      and(
        eq(kidsWorkshopEnrollments.id, s.id),
        eq(kidsWorkshopEnrollments.status, expected.status),
        eq(kidsWorkshopEnrollments.paymentStatus, expected.paymentStatus),
        expected.attendance ? eq(kidsWorkshopEnrollments.attendance, expected.attendance) : isNull(kidsWorkshopEnrollments.attendance)
      )
    )
    .returning({ id: kidsWorkshopEnrollments.id });
  return rows.length === 1;
}

const CHANGED = "This booking just changed. Refresh and try again.";

/** What a prepaid outcome does to the stored payment columns. */
function refundPatch(s: LoadedSession, out: MoneyOutcome): Patch {
  if (!isPrepaid(s.snapshot) || out.refundPaise <= 0) return {};
  return { paymentStatus: "refund_due", refundPaise: out.refundPaise };
}

async function post(tx: Tx, s: LoadedSession, out: Pick<MoneyOutcome, "entries">, scope: Scope, at: Date, notes: string) {
  await postLedgerEntries(tx, { vendorId: s.vendorId, sourceKind: s.kind, sourceId: s.id, drafts: out.entries, createdBy: actorId(scope), notes, at });
}

/** Provider answers a kids request. */
export async function respondToRequest(input: { id: string; scope: Extract<Scope, { actor: "provider" }>; decision: "accept" | "decline"; reason?: string; now?: Date }) {
  const now = input.now ?? new Date();
  const policy = await getSessionPolicy();
  return getDb().transaction(async (tx) => {
    const s = await loadSession(tx, "kids_booking", input.id, input.scope, policy);
    if (!s) return fail("Booking not found.");
    const guard = canTransition(s.snapshot, input.decision, "provider", now);
    if (!guard.ok) return fail(guard.reason);
    if (input.decision === "accept") {
      return (await applyPatch(tx, s, { status: "confirmed", confirmedAt: now }, now)) ? { ok: true as const, session: s } : fail(CHANGED);
    }
    // A decline is a provider cancel: anything prepaid goes back in full.
    const out = cancelOutcome({ kind: s.kind, id: s.id, pricePaise: s.pricePaise, prepaid: isPrepaid(s.snapshot), commissionBps: s.commissionBps, policy, at: now, actor: "provider", startsAt: s.snapshot.startsAt, cutoffHours: s.cutoffHours });
    const ok = await applyPatch(tx, s, { status: "cancelled", cancelledAt: now, cancelledBy: "provider", cancelReason: input.reason || "Declined by the provider", ...refundPatch(s, out) }, now);
    return ok ? { ok: true as const, session: s } : fail(CHANGED);
  });
}

/**
 * Cancels an open session. A household cancelling inside the cutoff pays the
 * late charge (the provider earns it); every other cancel refunds in full.
 */
export async function cancelSession(input: { kind: SessionKind; id: string; scope: Exclude<Scope, { actor: "system" }>; reason?: string; now?: Date }) {
  const now = input.now ?? new Date();
  const policy = await getSessionPolicy();
  return getDb().transaction(async (tx) => {
    const s = await loadSession(tx, input.kind, input.id, input.scope, policy);
    if (!s) return fail("Booking not found.");
    const state = sessionState(s.snapshot, now);
    if (state === "cancelled" || state === "declined") return { ok: true as const, already: true as const, session: s, late: false, refundPaise: s.snapshot.refundPaise ?? 0, chargedPaise: 0, wasConfirmed: false };
    const guard = canTransition(s.snapshot, "cancel", input.scope.actor, now);
    if (!guard.ok) return fail(guard.reason);
    const out = cancelOutcome({ kind: s.kind, id: s.id, pricePaise: s.pricePaise, prepaid: isPrepaid(s.snapshot), commissionBps: s.commissionBps, policy, at: now, actor: input.scope.actor, startsAt: s.snapshot.startsAt, cutoffHours: s.cutoffHours });
    const fallback = input.scope.actor === "household" ? "Cancelled by you" : input.scope.actor === "provider" ? "Cancelled by the provider" : "Cancelled by RUXs";
    const ok = await applyPatch(tx, s, { status: "cancelled", cancelledAt: now, cancelledBy: input.scope.actor, cancelReason: input.reason || fallback, ...refundPatch(s, out) }, now);
    if (!ok) return fail(CHANGED);
    await post(tx, s, out, input.scope, now, `Late cancellation · ${s.number}`);
    return { ok: true as const, already: false as const, session: s, late: out.late, refundPaise: isPrepaid(s.snapshot) ? out.refundPaise : 0, chargedPaise: out.chargedPaise, wasConfirmed: state === "upcoming" };
  });
}

/**
 * Records how a session went. Prepaid: the provider earns what the household
 * is charged, on hold. Pay at session: `cashCollected` says whether the
 * provider already has the money (the default, as before) or it is still due.
 */
export async function closeSession(input: {
  kind: SessionKind;
  id: string;
  scope: Exclude<Scope, { actor: "household" }>;
  outcome: "attended" | "no_show";
  cashCollected?: boolean;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const policy = await getSessionPolicy();
  return getDb().transaction(async (tx) => {
    const s = await loadSession(tx, input.kind, input.id, input.scope, policy);
    if (!s) return fail("Booking not found.");
    const action = input.scope.actor === "system" ? "auto_complete" : input.outcome === "attended" ? "mark_attended" : "mark_no_show";
    const guard = canTransition(s.snapshot, action, input.scope.actor, now);
    if (!guard.ok) return fail(guard.reason);
    const prepaid = isPrepaid(s.snapshot);
    const base = { kind: s.kind, id: s.id, pricePaise: s.pricePaise, commissionBps: s.commissionBps, policy, at: now };
    const out = closeOutcome({ ...base, prepaid, outcome: input.outcome });
    const cashNow = !prepaid && input.outcome === "attended" && s.snapshot.paymentStatus === "unpaid" && s.snapshot.paymentMode === "pay_at_session" && input.cashCollected !== false;
    const stored = storedOutcome(s.kind, input.outcome);
    const ok = await applyPatch(
      tx,
      s,
      {
        ...(s.kind === "kids_enrollment" ? { attendance: stored as "attended" | "absent" } : { status: stored }),
        closedAt: now,
        ...refundPatch(s, out),
        ...(cashNow ? { paymentStatus: "paid", collectedAt: now } : {}),
      },
      now
    );
    if (!ok) return fail(CHANGED);
    const entries = cashNow ? cashCollected(base) : out.entries;
    await post(tx, s, { entries }, input.scope, now, `${input.outcome === "attended" ? "Session" : "No-show"} · ${s.number}`);
    return { ok: true as const, session: s, chargedPaise: out.chargedPaise, refundPaise: out.refundPaise, cashCollected: cashNow };
  });
}

/** The provider took the cash for an attended pay-at-session class that was left "due". */
export async function collectCash(input: { kind: SessionKind; id: string; scope: Extract<Scope, { actor: "provider" | "admin" }>; now?: Date }) {
  const now = input.now ?? new Date();
  const policy = await getSessionPolicy();
  return getDb().transaction(async (tx) => {
    const s = await loadSession(tx, input.kind, input.id, input.scope, policy);
    if (!s) return fail("Booking not found.");
    const guard = canTransition(s.snapshot, "collect_cash", input.scope.actor, now);
    if (!guard.ok) return fail(guard.reason);
    if (!(await applyPatch(tx, s, { paymentStatus: "paid", collectedAt: now }, now))) return fail(CHANGED);
    const entries = cashCollected({ kind: s.kind, id: s.id, pricePaise: s.pricePaise, commissionBps: s.commissionBps, policy, at: now });
    await post(tx, s, { entries }, input.scope, now, `Cash session · ${s.number}`);
    return { ok: true as const, session: s };
  });
}

/**
 * Admin refunds a session after it was closed (a dispute): the household is
 * owed `refundPaise` and the provider's earning is reversed by the same share.
 * If that money was already paid out, the provider's balance goes negative
 * and the next payout nets it off.
 */
export async function refundClosedSession(input: { kind: SessionKind; id: string; scope: Extract<Scope, { actor: "admin" }>; refundPaise?: number; reason: string; now?: Date }) {
  const now = input.now ?? new Date();
  const policy = await getSessionPolicy();
  return getDb().transaction(async (tx) => {
    const s = await loadSession(tx, input.kind, input.id, input.scope, policy);
    if (!s) return fail("Booking not found.");
    const guard = canTransition(s.snapshot, "refund_after_close", "admin", now);
    if (!guard.ok) return fail(guard.reason);
    const refundPaise = input.refundPaise ?? s.pricePaise;
    if (!Number.isInteger(refundPaise) || refundPaise < 1 || refundPaise > s.pricePaise) return fail("Refund must be between ₹0.01 and the session price");
    const posted = await sessionPosted(tx, s.kind, s.id);
    if (posted.reversed) return fail("This session's earning was already reversed");
    if (!(await applyPatch(tx, s, { paymentStatus: "refund_due", refundPaise }, now))) return fail(CHANGED);
    // Only what the provider actually earned can be taken back.
    const entries = refundAfterClose({ kind: s.kind, id: s.id, refundPaise: Math.min(refundPaise, Math.max(0, posted.earningPaise)), posted: { ...posted, earningPaise: Math.max(0, posted.earningPaise) }, at: now });
    await post(tx, s, { entries }, input.scope, now, `Refund · ${input.reason}`.slice(0, 300));
    return { ok: true as const, session: s, refundPaise, reversedPaise: entries.reduce((n, e) => n + e.amountPaise, 0) };
  });
}

/**
 * Housekeeping from the cron tick, safe to run any number of times:
 *  - a kids request nobody answered before its start becomes "expired";
 *  - an online hold that ran out is released;
 *  - a prepaid session nobody closed is marked attended after the policy's wait,
 *    so its money is not stuck as "pending" for ever;
 *  - the ledger is reconciled against closed prepaid sessions.
 */
export async function sweepSessions(now = new Date()) {
  const db = getDb();
  const policy = await getSessionPolicy();
  const expiredRequests = await db
    .update(kidsServiceBookings)
    .set({ bookingStatus: "cancelled", cancelledBy: "system", cancelledAt: now, cancellationReason: "Not accepted in time", updatedAt: now })
    .where(and(eq(kidsServiceBookings.bookingStatus, "held"), lt(kidsServiceBookings.startsAt, now)))
    .returning({ id: kidsServiceBookings.id });
  const expiredHolds = await db
    .update(bookings)
    .set({ status: "cancelled", cancelledBy: "system", cancelledAt: now, cancelReason: "Payment not completed in time", updatedAt: now })
    .where(and(eq(bookings.status, "held"), lt(bookings.heldUntil, now)))
    .returning({ id: bookings.id });

  const waitedUntil = new Date(now.getTime() - policy.autoCompleteHours * 3_600_000);
  const adult = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "confirmed"), eq(bookings.paymentMode, "online"), eq(bookings.paymentStatus, "paid"), lt(bookings.endsAt, waitedUntil)))
    .limit(200);
  const kids = await db
    .select({ id: kidsServiceBookings.id })
    .from(kidsServiceBookings)
    .where(
      and(
        eq(kidsServiceBookings.bookingStatus, "confirmed"),
        lt(kidsServiceBookings.endsAt, waitedUntil),
        eq(kidsServiceBookings.paymentMode, "online"),
        eq(kidsServiceBookings.paymentStatus, "paid")
      )
    )
    .limit(200);
  let autoCompleted = 0;
  for (const [kind, rows] of [["booking", adult], ["kids_booking", kids]] as const) {
    for (const row of rows) {
      const res = await closeSession({ kind, id: row.id, scope: { actor: "system" }, outcome: "attended", now });
      if (res.ok) autoCompleted++;
    }
  }
  // Last: any prepaid session closed without its entries (code running before this ledger existed) gets them.
  await reconcileSessionLedger(db, policy.holdDays);
  return { expiredRequests: expiredRequests.length, expiredHolds: expiredHolds.length, autoCompleted };
}

/** Sessions a provider still has to close, oldest first (Today and Earnings prompts). */
export async function countSessionsToClose(vendorId: string, now = new Date()) {
  const db = getDb();
  const [adult] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bookings)
    .where(and(eq(bookings.vendorId, vendorId), eq(bookings.status, "confirmed"), lt(bookings.startsAt, now)));
  const [kids] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(kidsServiceBookings)
    .where(and(eq(kidsServiceBookings.vendorId, vendorId), inArray(kidsServiceBookings.bookingStatus, ["confirmed"]), lt(kidsServiceBookings.startsAt, now)));
  return (adult?.n ?? 0) + (kids?.n ?? 0);
}
