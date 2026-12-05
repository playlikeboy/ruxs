"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bookings, kidsServiceBookings, kidsWorkshopEnrollments, payments, platformSettings, shopOrders, vendorPayoutEvents, vendorPayouts, vendors } from "@/db/schema";
import { requireAdmin, requireVendorAccess } from "@/lib/auth/session";
import { refundRazorpayPayment } from "@/lib/razorpay";
import { rupeesToPaise } from "@/core/money";
import { todayIST } from "@/core/time";
import { cancelSession, refundClosedSession } from "@/features/bookings/session-service";
import { approvePayoutBatch, cancelPayoutBatch, createPayoutBatch, failPayout, hasOpenPayout, lockVendorPayouts, markPayoutPaid, rejectPayout, reversePayout, startBatchTransfers } from "./batches";
import { getSessionPolicy } from "./policy";
import { PAYOUT_SCOPES, computeVendorBalance } from "./queries";
import { postLedgerEntries } from "./session-ledger";

function fail(error: string) {
  return { ok: false as const, error };
}

const id = z.string().min(1).max(64);
const reference = z.string().trim().min(3, "Enter the UTR / transfer reference").max(80);
const reason = z.string().trim().min(3, "Say why, in a few words").max(200);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const sessionKind = z.enum(["booking", "kids_booking", "kids_enrollment"]);

async function revalidateMoney(vendorId?: string | null, batchId?: string | null) {
  revalidatePath("/admin/payouts");
  if (batchId) revalidatePath(`/admin/payouts/batches/${batchId}`);
  if (!vendorId) return;
  revalidatePath(`/admin/payouts/providers/${vendorId}`);
  const [v] = await getDb().select({ slug: vendors.slug }).from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  if (v) revalidatePath(`/merchant-panel/${v.slug}/earnings`);
}

/** Owner asks RUXs to send the whole available balance. One open payout at a time. */
export async function requestWithdrawal(input: unknown) {
  const parsed = z.object({ slug: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return fail("Invalid request");

  const access = await requireVendorAccess(parsed.data.slug, ["owner"]);
  if (!access.vendor.upiVpa) return fail("Add your UPI ID in Settings first, so RUXs knows where to send the money");
  const db = getDb();
  const policy = await getSessionPolicy(db);

  // The per-vendor lock serialises double taps and admin payouts, so the
  // balance read and the insert cannot both pass for the same money.
  const error = await db.transaction(async (tx) => {
    await lockVendorPayouts(tx, access.vendorId);
    if (await hasOpenPayout(tx, access.vendorId)) return "You already have a payout in progress";

    const balance = await computeVendorBalance(access.vendorId, access.vendor.commissionBps, tx);
    if (balance.availablePaise < 100) return "Nothing to withdraw yet";
    if (balance.availablePaise < policy.payoutMinPaise) return "Your balance is below the minimum payout. It carries forward to the next one.";

    const now = new Date();
    const [payout] = await tx
      .insert(vendorPayouts)
      .values({ vendorId: access.vendorId, amountPaise: balance.availablePaise, period: todayIST().slice(0, 7), requestedBy: access.user.id, cutoffAt: now, upiVpa: access.vendor.upiVpa })
      .returning({ id: vendorPayouts.id });
    await tx.insert(vendorPayoutEvents).values({ payoutId: payout!.id, action: "requested", toStatus: "requested", actorUserId: access.user.id });
    return null;
  });
  if (error) return fail(error);
  await revalidateMoney(access.vendorId);
  return { ok: true as const };
}

/** After sending the money (UPI/NEFT), admin records the transfer reference. Debits the provider ledger once. */
export async function adminMarkPayoutPaid(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ payoutId: id, reference }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const res = await markPayoutPaid({ ...parsed.data, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(res.vendorId, await batchOf(parsed.data.payoutId));
  return { ok: true as const };
}

/** Rejects a withdrawal request, or removes one provider from a draft batch. The money stays in their balance. */
export async function adminRejectPayout(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ payoutId: id, note: z.string().trim().max(200).optional() }).safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const res = await rejectPayout({ ...parsed.data, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(res.vendorId, await batchOf(parsed.data.payoutId));
  return { ok: true as const };
}

/** The transfer did not go through: nothing was debited and the money is available again. */
export async function adminFailPayout(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ payoutId: id, reason }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const res = await failPayout({ ...parsed.data, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(res.vendorId, await batchOf(parsed.data.payoutId));
  return { ok: true as const };
}

/** A paid transfer bounced back: a reversing ledger entry returns the amount to the provider's balance. */
export async function adminReversePayout(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ payoutId: id, reason }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const res = await reversePayout({ ...parsed.data, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(res.vendorId, await batchOf(parsed.data.payoutId));
  return { ok: true as const };
}

async function batchOf(payoutId: string) {
  const [row] = await getDb().select({ batchId: vendorPayouts.batchId }).from(vendorPayouts).where(eq(vendorPayouts.id, payoutId)).limit(1);
  return row?.batchId ?? null;
}

/** Admin pays a vendor's full available balance without waiting for a request or a batch. */
export async function adminRecordPayout(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ vendorId: id, reference }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");

  const db = getDb();
  const [vendor] = await db.select().from(vendors).where(eq(vendors.id, parsed.data.vendorId)).limit(1);
  if (!vendor) return fail("Vendor not found");

  const error = await db.transaction(async (tx) => {
    await lockVendorPayouts(tx, vendor.id);
    if (await hasOpenPayout(tx, vendor.id)) return "This provider already has a payout in progress";
    const [dupe] = await tx.select({ id: vendorPayouts.id }).from(vendorPayouts).where(and(eq(vendorPayouts.reference, parsed.data.reference), eq(vendorPayouts.status, "paid"))).limit(1);
    if (dupe) return "This reference is already recorded on another payout";
    const balance = await computeVendorBalance(vendor.id, vendor.commissionBps, tx);
    if (balance.availablePaise < 100) return "Nothing available to pay out";

    const now = new Date();
    const [payout] = await tx
      .insert(vendorPayouts)
      .values({ vendorId: vendor.id, amountPaise: balance.availablePaise, status: "paid", period: todayIST().slice(0, 7), requestedBy: user.id, processedBy: user.id, processedAt: now, reference: parsed.data.reference, cutoffAt: now, upiVpa: vendor.upiVpa })
      .returning({ id: vendorPayouts.id });
    await postLedgerEntries(tx, {
      vendorId: vendor.id,
      sourceKind: "payout",
      sourceId: payout!.id,
      drafts: [{ type: "payout", amountPaise: -balance.availablePaise, grossPaise: balance.availablePaise, rateBps: null, availableAt: now, key: `payout:${payout!.id}:paid` }],
      createdBy: user.id,
      notes: `Payout · ${parsed.data.reference}`,
      at: now,
    });
    await tx.insert(vendorPayoutEvents).values({ payoutId: payout!.id, action: "paid", toStatus: "paid", note: parsed.data.reference, actorUserId: user.id });
    return null;
  });
  if (error) return fail(error);
  await revalidateMoney(vendor.id);
  return { ok: true as const };
}

/* -------------------------------------------------------------------------- */
/* Batches                                                                    */
/* -------------------------------------------------------------------------- */

/** Creates the draft payouts for a closed IST period. Submitting the same period twice returns the same batch. */
export async function adminCreatePayoutBatch(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ periodStart: day, periodEnd: day, scope: z.enum(PAYOUT_SCOPES) }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid period");
  const res = await createPayoutBatch({ ...parsed.data, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(null, res.batchId);
  return { ok: true as const, batchId: res.batchId, created: res.created };
}

export async function adminApprovePayoutBatch(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ batchId: id }).safeParse(input);
  if (!parsed.success) return fail("Invalid batch");
  const res = await approvePayoutBatch({ batchId: parsed.data.batchId, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(null, parsed.data.batchId);
  return { ok: true as const, approved: res.approved };
}

export async function adminStartBatchTransfers(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ batchId: id }).safeParse(input);
  if (!parsed.success) return fail("Invalid batch");
  const res = await startBatchTransfers({ batchId: parsed.data.batchId, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(null, parsed.data.batchId);
  return { ok: true as const };
}

export async function adminCancelPayoutBatch(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ batchId: id, note: z.string().trim().max(200).optional() }).safeParse(input);
  if (!parsed.success) return fail("Invalid batch");
  const res = await cancelPayoutBatch({ ...parsed.data, adminId: user.id });
  if (!res.ok) return res;
  await revalidateMoney(null, parsed.data.batchId);
  return { ok: true as const };
}

/* -------------------------------------------------------------------------- */
/* Adjustments, refunds and policy                                            */
/* -------------------------------------------------------------------------- */

/**
 * A manual correction on a provider's ledger: positive credits the provider,
 * negative debits them. Never an edit: a wrong adjustment is fixed by another one.
 * `clientKey` comes from the form, so a double submit posts once.
 */
export async function adminAdjustLedger(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z
    .object({ vendorId: id, direction: z.enum(["credit", "debit"]), amountRupees: z.string().trim().min(1).max(12), note: reason, clientKey: z.string().uuid() })
    .safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid adjustment");
  const paise = rupeesToPaise(parsed.data.amountRupees);
  if (!Number.isInteger(paise) || paise < 1 || paise > 100_000_000) return fail("Enter an amount between ₹0.01 and ₹10,00,000");
  const db = getDb();
  const [vendor] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.id, parsed.data.vendorId)).limit(1);
  if (!vendor) return fail("Provider not found");
  const now = new Date();
  await db.transaction(async (tx) => {
    await lockVendorPayouts(tx, vendor.id);
    await postLedgerEntries(tx, {
      vendorId: vendor.id,
      sourceKind: "manual",
      sourceId: null,
      drafts: [{ type: "adjustment", amountPaise: parsed.data.direction === "credit" ? paise : -paise, grossPaise: paise, rateBps: null, availableAt: now, key: `adj:${parsed.data.clientKey}` }],
      createdBy: user.id,
      notes: parsed.data.note,
      at: now,
    });
  });
  await revalidateMoney(vendor.id);
  return { ok: true as const };
}

/**
 * Refunds a session after it was closed (a dispute). The household is owed the
 * amount and the provider's earning is reversed on the ledger by the same share.
 */
export async function adminRefundClosedSession(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ kind: sessionKind, id, refundRupees: z.string().trim().max(12).optional(), reason }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const refundPaise = parsed.data.refundRupees ? rupeesToPaise(parsed.data.refundRupees) : undefined;
  if (refundPaise !== undefined && refundPaise < 1) return fail("Enter the refund amount in rupees");
  const res = await refundClosedSession({ kind: parsed.data.kind, id: parsed.data.id, scope: { actor: "admin", userId: user.id }, refundPaise, reason: parsed.data.reason });
  if (!res.ok) return res;
  await revalidateMoney(res.session.vendorId);
  revalidatePath("/admin/bookings");
  revalidatePath(parsed.data.kind === "booking" ? `/app/bookings/${parsed.data.id}` : `/app/kids/bookings/${parsed.data.id}`);
  return { ok: true as const, refundPaise: res.refundPaise };
}

/** Admin cancels any open session; anything prepaid is refunded in full. */
export async function adminCancelSession(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = z.object({ kind: sessionKind, id, reason }).safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const res = await cancelSession({ kind: parsed.data.kind, id: parsed.data.id, scope: { actor: "admin", userId: user.id }, reason: parsed.data.reason });
  if (!res.ok) return res;
  if (res.already) return fail("This session is already cancelled");
  await revalidateMoney(res.session.vendorId);
  revalidatePath("/admin/bookings");
  return { ok: true as const };
}

/** Full refund through Razorpay for a paid online order that was cancelled or declined. */
export async function adminRefundShopOrder(input: unknown) {
  await requireAdmin();
  const parsed = z.object({ orderId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return fail("Invalid input");

  const db = getDb();
  const [row] = await db
    .select({ order: shopOrders, payment: payments })
    .from(shopOrders)
    .innerJoin(payments, and(eq(payments.shopOrderId, shopOrders.id), eq(payments.status, "paid")))
    .where(and(eq(shopOrders.id, parsed.data.orderId), eq(shopOrders.paymentStatus, "refund_due")))
    .limit(1);
  if (!row || !row.payment.razorpayPaymentId) return fail("No refund is due for this order");

  try {
    await refundRazorpayPayment(row.payment.razorpayPaymentId, row.payment.amountPaise, `RUXs order ${row.order.number}`);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Refund failed");
  }
  await db
    .update(shopOrders)
    .set({ paymentStatus: "refunded", updatedAt: new Date() })
    .where(eq(shopOrders.id, row.order.id));
  revalidatePath("/admin/payouts");
  revalidatePath(`/app/orders/${row.order.id}`);
  return { ok: true as const };
}

/**
 * Sends the refund a session owes through Razorpay: the stored `refund_paise`
 * (a late cancel or no-show may keep part of the price), or the whole payment
 * when none was stored (a payment that arrived after the hold expired).
 */
export async function adminRefundBooking(input: unknown) {
  await requireAdmin();
  const parsed = z.object({ bookingId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return fail("Invalid input");

  const db = getDb();
  const [row] = await db
    .select({ booking: bookings, payment: payments })
    .from(bookings)
    .innerJoin(payments, and(eq(payments.bookingId, bookings.id), eq(payments.status, "paid")))
    .where(and(eq(bookings.id, parsed.data.bookingId), eq(bookings.paymentStatus, "refund_due")))
    .limit(1);
  if (!row || !row.payment.razorpayPaymentId) return fail("No refund is due for this booking");
  const amountPaise = Math.min(row.payment.amountPaise, row.booking.refundPaise > 0 ? row.booking.refundPaise : row.payment.amountPaise);

  // Claim the refund first so two admins (or a double tap) cannot both send it.
  const [claimed] = await db
    .update(bookings)
    .set({ paymentStatus: "refunded", refundPaise: amountPaise, updatedAt: new Date() })
    .where(and(eq(bookings.id, row.booking.id), eq(bookings.paymentStatus, "refund_due")))
    .returning({ id: bookings.id });
  if (!claimed) return fail("This refund was already sent");
  try {
    await refundRazorpayPayment(row.payment.razorpayPaymentId, amountPaise, `RUXs booking ${row.booking.number}`);
  } catch (err) {
    await db.update(bookings).set({ paymentStatus: "refund_due", updatedAt: new Date() }).where(eq(bookings.id, row.booking.id));
    return fail(err instanceof Error ? err.message : "Refund failed");
  }
  revalidatePath("/admin/payouts");
  revalidatePath(`/app/bookings/${row.booking.id}`);
  return { ok: true as const };
}

/**
 * Records that a kids session or workshop refund was returned to the family.
 * These have no Razorpay payment yet (checkout is not wired), so the transfer is manual.
 */
export async function adminMarkKidsRefunded(input: unknown) {
  await requireAdmin();
  const parsed = z.object({ kind: z.enum(["kids_booking", "kids_enrollment"]), id }).safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const db = getDb();
  const now = new Date();
  const updated =
    parsed.data.kind === "kids_booking"
      ? await db.update(kidsServiceBookings).set({ paymentStatus: "refunded", updatedAt: now }).where(and(eq(kidsServiceBookings.id, parsed.data.id), eq(kidsServiceBookings.paymentStatus, "refund_due"))).returning({ id: kidsServiceBookings.id })
      : await db.update(kidsWorkshopEnrollments).set({ paymentStatus: "refunded", updatedAt: now }).where(and(eq(kidsWorkshopEnrollments.id, parsed.data.id), eq(kidsWorkshopEnrollments.paymentStatus, "refund_due"))).returning({ id: kidsWorkshopEnrollments.id });
  if (updated.length === 0) return fail("No refund is due for this booking");
  revalidatePath("/admin/payouts");
  revalidatePath("/app/kids/bookings");
  return { ok: true as const };
}

/** Saves the class and session money policy (docs/CLASS_PAYMENTS_AND_PAYOUTS.md §8). Applies to events from now on. */
export async function adminSaveSessionPolicy(input: unknown) {
  const { user } = await requireAdmin();
  const percent = z.coerce.number().int().min(0).max(100);
  const parsed = z
    .object({
      holdDays: z.coerce.number().int().min(0).max(30),
      payoutCycle: z.enum(["weekly", "fortnightly", "monthly"]),
      payoutMinRupees: z.coerce.number().int().min(1).max(100000),
      cashCommission: z.boolean(),
      lateCancelChargePercent: percent,
      noShowChargePercent: percent,
      workshopCancelHours: z.coerce.number().int().min(0).max(720),
      autoCompleteHours: z.coerce.number().int().min(1).max(720),
    })
    .safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid settings");
  const d = parsed.data;
  const values = {
    sessionHoldDays: d.holdDays,
    sessionPayoutCycle: d.payoutCycle,
    sessionPayoutMinPaise: d.payoutMinRupees * 100,
    sessionCashCommission: d.cashCommission,
    sessionLateCancelChargeBps: d.lateCancelChargePercent * 100,
    sessionNoShowChargeBps: d.noShowChargePercent * 100,
    sessionWorkshopCancelHours: d.workshopCancelHours,
    sessionAutoCompleteHours: d.autoCompleteHours,
    updatedBy: user.id,
    updatedAt: new Date(),
  };
  await getDb().insert(platformSettings).values({ id: 1, ...values }).onConflictDoUpdate({ target: platformSettings.id, set: values });
  revalidatePath("/admin/payouts");
  revalidatePath("/admin/payouts/policy");
  return { ok: true as const };
}
