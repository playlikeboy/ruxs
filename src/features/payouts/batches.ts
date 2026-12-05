import "server-only";
import crypto from "crypto";
import { and, eq, inArray, like, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { payoutBatches, vendorPayoutEvents, vendorPayouts, vendors } from "@/db/schema";
import { OPEN_PAYOUT_STATUSES, batchLineAmount, batchStatus, canPayoutMove, payableBy, periodCutoff, validatePeriod, type PayoutStatus } from "@/core/provider-ledger";
import { todayIST } from "@/core/time";
import { getSessionPolicy } from "./policy";
import { inPayoutScope, readVendorMoney, type PayoutScope } from "./queries";
import { postLedgerEntries, reconcileSessionLedger, type Tx } from "./session-ledger";

/**
 * Payout batches and payout rows (docs/CLASS_PAYMENTS_AND_PAYOUTS.md §7).
 * No auth here: the "use server" actions call requireAdmin() and pass the admin's id.
 *
 * Money cannot leave twice because every mutation takes the provider's
 * advisory lock, an open payout reserves its amount (one per provider, also a
 * unique index), and "paid" posts a ledger debit under a unique key.
 */

function fail(error: string) {
  return { ok: false as const, error };
}

/** Transaction-scoped lock on one provider's payouts. */
export async function lockVendorPayouts(tx: Tx, vendorId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"payout:" + vendorId}))`);
}

async function logEvent(tx: Tx, e: { batchId?: string | null; payoutId?: string | null; action: string; from?: string | null; to?: string | null; note?: string | null; actor: string }) {
  await tx.insert(vendorPayoutEvents).values({ batchId: e.batchId ?? null, payoutId: e.payoutId ?? null, action: e.action, fromStatus: e.from ?? null, toStatus: e.to ?? null, note: e.note ?? null, actorUserId: e.actor });
}

/** Re-derives a batch's status from its rows after any of them changed. */
async function rollUp(tx: Tx, batchId: string | null) {
  if (!batchId) return;
  const lines = await tx.select({ status: vendorPayouts.status }).from(vendorPayouts).where(eq(vendorPayouts.batchId, batchId));
  await tx.update(payoutBatches).set({ status: batchStatus(lines.map((l) => l.status)), updatedAt: new Date() }).where(eq(payoutBatches.id, batchId));
}

function batchNumber(periodEnd: string) {
  return `PB-${periodEnd.replaceAll("-", "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

/**
 * Creates a draft batch for an IST period: one payout row per provider in
 * scope whose balance at the cutoff reaches the minimum. Re-submitting the
 * same period and scope returns the batch that already exists.
 */
export async function createPayoutBatch(input: { periodStart: string; periodEnd: string; scope: PayoutScope; adminId: string; now?: Date }) {
  const now = input.now ?? new Date();
  const invalid = validatePeriod(input.periodStart, input.periodEnd, todayIST(now));
  if (invalid) return fail(invalid);
  const db = getDb();
  const policy = await getSessionPolicy(db);
  // Any session closed without its entries is posted first, so the batch sees everything.
  await reconcileSessionLedger(db, policy.holdDays);

  const key = `batch:${input.periodStart}:${input.periodEnd}:${input.scope}`;
  const cutoff = periodCutoff(input.periodEnd);
  return db.transaction(async (tx) => {
    // One batch is built at a time; a double submit waits here and then finds the first one.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('payout-batch'))`);
    // A cancelled batch keeps its key; a replacement gets a "#n" suffix so both stay on record.
    const same = await tx.select().from(payoutBatches).where(or(eq(payoutBatches.idempotencyKey, key), like(payoutBatches.idempotencyKey, `${key}#%`)));
    const existing = same.find((b) => b.status !== "cancelled");
    if (existing) return { ok: true as const, batchId: existing.id, created: false as const, lines: 0 };
    const [batch] = await tx
      .insert(payoutBatches)
      .values({ number: batchNumber(input.periodEnd), periodStart: input.periodStart, periodEnd: input.periodEnd, cutoffAt: cutoff, scope: input.scope, idempotencyKey: same.length ? `${key}#${same.length + 1}` : key, createdBy: input.adminId })
      .returning();

    const candidates = (await tx.select().from(vendors).where(ne(vendors.status, "pending")).orderBy(vendors.name)).filter((v) => inPayoutScope(input.scope, v));
    let lines = 0;
    for (const v of candidates) {
      await lockVendorPayouts(tx, v.id);
      const money = await readVendorMoney(tx, v.id, v.commissionBps);
      const amount = batchLineAmount({
        collectionsNetPaise: money.collections.settledPaise - money.collections.feePaise,
        entries: money.entries,
        cutoff,
        hasOpenPayout: money.openPayouts > 0,
        minPaise: policy.payoutMinPaise,
      });
      if (amount === null || !v.upiVpa) continue;
      const [payout] = await tx
        .insert(vendorPayouts)
        .values({ vendorId: v.id, amountPaise: amount, status: "draft", period: input.periodEnd.slice(0, 7), requestedBy: input.adminId, batchId: batch!.id, periodStart: input.periodStart, periodEnd: input.periodEnd, cutoffAt: cutoff, idempotencyKey: `batch:${batch!.id}:${v.id}`, upiVpa: v.upiVpa })
        .onConflictDoNothing()
        .returning({ id: vendorPayouts.id });
      if (!payout) continue;
      lines++;
      await logEvent(tx, { batchId: batch!.id, payoutId: payout.id, action: "drafted", to: "draft", actor: input.adminId });
    }
    if (lines === 0) {
      // Nothing to pay: leave no empty batch behind.
      await tx.delete(payoutBatches).where(eq(payoutBatches.id, batch!.id));
      return fail("No provider has a balance at or above the minimum payout for this period.");
    }
    await logEvent(tx, { batchId: batch!.id, action: "batch_created", to: "draft", note: `${lines} ${lines === 1 ? "payout" : "payouts"}`, actor: input.adminId });
    return { ok: true as const, batchId: batch!.id, created: true as const, lines };
  });
}

/** Moves one payout row, under the provider lock, if the state machine allows it. Returns the row or an error. */
type PayoutRow = typeof vendorPayouts.$inferSelect;
type Moved = { error: string } | { row: PayoutRow; updated: PayoutRow };

async function movePayout(tx: Tx, payoutId: string, to: PayoutStatus, set: Partial<typeof vendorPayouts.$inferInsert>): Promise<Moved> {
  const [found] = await tx.select().from(vendorPayouts).where(eq(vendorPayouts.id, payoutId)).limit(1);
  if (!found) return { error: "Payout not found" };
  await lockVendorPayouts(tx, found.vendorId);
  // Re-read under the lock: a concurrent action may have moved it.
  const [row] = await tx.select().from(vendorPayouts).where(eq(vendorPayouts.id, payoutId)).limit(1);
  if (!row || !canPayoutMove(row.status as PayoutStatus, to)) return { error: row?.status === to ? `This payout is already ${to}` : "This payout was already processed" };
  const [updated] = await tx.update(vendorPayouts).set({ status: to, ...set }).where(and(eq(vendorPayouts.id, payoutId), eq(vendorPayouts.status, row.status))).returning();
  if (!updated) return { error: "This payout was already processed" };
  return { row, updated };
}

/**
 * Approves every draft row of a batch. Each amount is checked against the
 * ledger again: if the balance fell since the draft (a refund, a reversal) the
 * row is lowered, and dropped if it is now under the minimum.
 */
export async function approvePayoutBatch(input: { batchId: string; adminId: string }) {
  const db = getDb();
  const policy = await getSessionPolicy(db);
  return db.transaction(async (tx) => {
    const [batch] = await tx.select().from(payoutBatches).where(eq(payoutBatches.id, input.batchId)).for("update").limit(1);
    if (!batch) return fail("Batch not found");
    if (batch.status !== "draft") return fail("This batch was already approved");
    const drafts = await tx
      .select({ payout: vendorPayouts, commissionBps: vendors.commissionBps })
      .from(vendorPayouts)
      .innerJoin(vendors, eq(vendorPayouts.vendorId, vendors.id))
      .where(and(eq(vendorPayouts.batchId, batch.id), eq(vendorPayouts.status, "draft")));
    const now = new Date();
    let approved = 0;
    for (const { payout, commissionBps } of drafts) {
      await lockVendorPayouts(tx, payout.vendorId);
      const money = await readVendorMoney(tx, payout.vendorId, commissionBps);
      const payable = money.collections.settledPaise - money.collections.feePaise + payableBy(money.entries, batch.cutoffAt);
      const amount = Math.min(payout.amountPaise, payable);
      if (amount < policy.payoutMinPaise) {
        await tx.update(vendorPayouts).set({ status: "rejected", note: "Balance fell below the minimum before approval", processedBy: input.adminId, processedAt: now }).where(and(eq(vendorPayouts.id, payout.id), eq(vendorPayouts.status, "draft")));
        await logEvent(tx, { batchId: batch.id, payoutId: payout.id, action: "dropped", from: "draft", to: "rejected", note: "Balance fell below the minimum", actor: input.adminId });
        continue;
      }
      await tx.update(vendorPayouts).set({ status: "approved", amountPaise: amount, approvedBy: input.adminId, approvedAt: now }).where(and(eq(vendorPayouts.id, payout.id), eq(vendorPayouts.status, "draft")));
      await logEvent(tx, { batchId: batch.id, payoutId: payout.id, action: "approved", from: "draft", to: "approved", note: amount < payout.amountPaise ? `Lowered from ${payout.amountPaise} to ${amount} paise` : null, actor: input.adminId });
      approved++;
    }
    await tx.update(payoutBatches).set({ approvedBy: input.adminId, approvedAt: now }).where(eq(payoutBatches.id, batch.id));
    await rollUp(tx, batch.id);
    return { ok: true as const, approved };
  });
}

/** Marks every approved row as "processing": the bank file or UPI run has started. */
export async function startBatchTransfers(input: { batchId: string; adminId: string }) {
  return getDb().transaction(async (tx) => {
    const [batch] = await tx.select().from(payoutBatches).where(eq(payoutBatches.id, input.batchId)).for("update").limit(1);
    if (!batch) return fail("Batch not found");
    const moved = await tx.update(vendorPayouts).set({ status: "processing" }).where(and(eq(vendorPayouts.batchId, batch.id), eq(vendorPayouts.status, "approved"))).returning({ id: vendorPayouts.id });
    if (moved.length === 0) return fail("No approved payouts to send");
    for (const m of moved) await logEvent(tx, { batchId: batch.id, payoutId: m.id, action: "processing", from: "approved", to: "processing", actor: input.adminId });
    await rollUp(tx, batch.id);
    return { ok: true as const, moved: moved.length };
  });
}

/** Discards a draft batch: every row is released and the money rolls into the next one. */
export async function cancelPayoutBatch(input: { batchId: string; adminId: string; note?: string }) {
  return getDb().transaction(async (tx) => {
    const [batch] = await tx.select().from(payoutBatches).where(eq(payoutBatches.id, input.batchId)).for("update").limit(1);
    if (!batch) return fail("Batch not found");
    if (batch.status !== "draft") return fail("Only a draft batch can be cancelled");
    const now = new Date();
    await tx.update(vendorPayouts).set({ status: "rejected", note: input.note || "Batch cancelled", processedBy: input.adminId, processedAt: now }).where(and(eq(vendorPayouts.batchId, batch.id), eq(vendorPayouts.status, "draft")));
    await tx.update(payoutBatches).set({ status: "cancelled", note: input.note || null, updatedAt: now }).where(eq(payoutBatches.id, batch.id));
    await logEvent(tx, { batchId: batch.id, action: "batch_cancelled", from: "draft", to: "cancelled", note: input.note, actor: input.adminId });
    return { ok: true as const };
  });
}

/** Removes one provider from a draft batch (a dispute, wrong UPI id), or rejects a withdrawal request. */
export async function rejectPayout(input: { payoutId: string; adminId: string; note?: string }) {
  return getDb().transaction(async (tx) => {
    const moved = await movePayout(tx, input.payoutId, "rejected", { note: input.note || null, processedBy: input.adminId, processedAt: new Date() });
    if ("error" in moved) return fail(moved.error);
    await logEvent(tx, { batchId: moved.row.batchId, payoutId: moved.row.id, action: "rejected", from: moved.row.status, to: "rejected", note: input.note, actor: input.adminId });
    await rollUp(tx, moved.row.batchId);
    return { ok: true as const, vendorId: moved.row.vendorId };
  });
}

/**
 * Records a transfer that was sent: the UTR is stored and the provider ledger
 * is debited. The debit's key is the payout id, so a replay can never post twice.
 */
export async function markPayoutPaid(input: { payoutId: string; reference: string; adminId: string; now?: Date }) {
  const now = input.now ?? new Date();
  const reference = input.reference.trim();
  return getDb().transaction(async (tx) => {
    const [dupe] = await tx
      .select({ id: vendorPayouts.id })
      .from(vendorPayouts)
      .where(and(eq(vendorPayouts.reference, reference), inArray(vendorPayouts.status, ["paid", "reversed"]), ne(vendorPayouts.id, input.payoutId)))
      .limit(1);
    if (dupe) return fail("This reference is already recorded on another payout");
    // The money must still be there: a refund or reversal after approval lowers the balance.
    const [target] = await tx
      .select({ vendorId: vendorPayouts.vendorId, amountPaise: vendorPayouts.amountPaise, commissionBps: vendors.commissionBps })
      .from(vendorPayouts)
      .innerJoin(vendors, eq(vendorPayouts.vendorId, vendors.id))
      .where(eq(vendorPayouts.id, input.payoutId))
      .limit(1);
    if (!target) return fail("Payout not found");
    await lockVendorPayouts(tx, target.vendorId);
    const money = await readVendorMoney(tx, target.vendorId, target.commissionBps);
    const payable = money.collections.settledPaise - money.collections.feePaise + payableBy(money.entries, now);
    if (payable < target.amountPaise) {
      return fail("This provider's balance fell below the payout amount after it was created. Mark it failed and include them in the next batch.");
    }
    const moved = await movePayout(tx, input.payoutId, "paid", { reference, processedBy: input.adminId, processedAt: now });
    if ("error" in moved) return fail(moved.error);
    const { row } = moved;
    await postLedgerEntries(tx, {
      vendorId: row.vendorId,
      sourceKind: "payout",
      sourceId: row.id,
      drafts: [{ type: "payout", amountPaise: -row.amountPaise, grossPaise: row.amountPaise, rateBps: null, availableAt: now, key: `payout:${row.id}:paid` }],
      createdBy: input.adminId,
      notes: `Payout · ${reference}`,
      at: now,
    });
    await logEvent(tx, { batchId: row.batchId, payoutId: row.id, action: "paid", from: row.status, to: "paid", note: reference, actor: input.adminId });
    await rollUp(tx, row.batchId);
    return { ok: true as const, vendorId: row.vendorId };
  });
}

/** The transfer did not go through. Nothing was debited; the money is available again. */
export async function failPayout(input: { payoutId: string; reason: string; adminId: string }) {
  return getDb().transaction(async (tx) => {
    const moved = await movePayout(tx, input.payoutId, "failed", { failureReason: input.reason, processedBy: input.adminId, processedAt: new Date() });
    if ("error" in moved) return fail(moved.error);
    await logEvent(tx, { batchId: moved.row.batchId, payoutId: moved.row.id, action: "failed", from: moved.row.status, to: "failed", note: input.reason, actor: input.adminId });
    await rollUp(tx, moved.row.batchId);
    return { ok: true as const, vendorId: moved.row.vendorId };
  });
}

/** A paid transfer came back (wrong UPI id, bank reversal): a reversing ledger entry returns the money to the balance. */
export async function reversePayout(input: { payoutId: string; reason: string; adminId: string; now?: Date }) {
  const now = input.now ?? new Date();
  return getDb().transaction(async (tx) => {
    const moved = await movePayout(tx, input.payoutId, "reversed", { failureReason: input.reason });
    if ("error" in moved) return fail(moved.error);
    const { row } = moved;
    await postLedgerEntries(tx, {
      vendorId: row.vendorId,
      sourceKind: "payout",
      sourceId: row.id,
      drafts: [{ type: "payout_reversal", amountPaise: row.amountPaise, grossPaise: row.amountPaise, rateBps: null, availableAt: now, key: `payout:${row.id}:reversed` }],
      createdBy: input.adminId,
      notes: `Payout reversed · ${input.reason}`.slice(0, 300),
      at: now,
    });
    await logEvent(tx, { batchId: row.batchId, payoutId: row.id, action: "reversed", from: "paid", to: "reversed", note: input.reason, actor: input.adminId });
    await rollUp(tx, row.batchId);
    return { ok: true as const, vendorId: row.vendorId };
  });
}

/** Whether a provider already has an open payout, read under the caller's lock. */
export async function hasOpenPayout(tx: Tx, vendorId: string) {
  const [open] = await tx.select({ id: vendorPayouts.id }).from(vendorPayouts).where(and(eq(vendorPayouts.vendorId, vendorId), inArray(vendorPayouts.status, OPEN_PAYOUT_STATUSES))).limit(1);
  return Boolean(open);
}
