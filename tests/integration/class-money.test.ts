/**
 * Class and session money, end to end against a disposable database:
 * household pays → provider closes the session → earning on the provider
 * ledger → payout batch → paid, plus cash sessions, cancellations, refunds
 * before and after a payout, and double submits.
 * Spec: docs/CLASS_PAYMENTS_AND_PAYOUTS.md. Only auth and cache are stubbed.
 *
 * Every scenario runs in its own random week far in the past (sessions are
 * closed with an explicit `now`), so batches from one run never collide with
 * another run on the same database.
 */
import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";

let currentUser = { id: "cm-household", primaryEmail: "cm@example.com", displayName: "Meera" };

mock.module("next/cache", () => ({ revalidatePath() {}, revalidateTag() {}, unstable_cache: (fn: unknown) => fn }));
mock.module("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Headers() }));
mock.module("@/features/notifications/dispatch", () => ({
  notifyAfter: () => {},
  notifyVendorAfter: () => {},
  notifyUsers: async () => {},
  vendorRecipientIds: async () => [],
}));
async function mockVendorAccess(slug: string) {
  const { getDb } = await import("@/db");
  const { vendors } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const [vendor] = await getDb().select().from(vendors).where(eq(vendors.slug, slug)).limit(1);
  if (!vendor) throw new Error("no vendor " + slug);
  return { vendorId: vendor.id, vendor, role: "owner", user: { id: "cm-merchant" } };
}
mock.module("@/lib/auth/session", () => ({
  requireUser: async () => currentUser,
  requireVendorAccess: mockVendorAccess,
  requireVendorModule: mockVendorAccess,
  requireCustomerByToken: async () => {
    throw new Error("not used");
  },
  requireAdmin: async () => ({ user: { id: "cm-admin" } }),
  isUserAdmin: async () => false,
  hashToken: (s: string) => s,
}));

const { scriptDb, scriptPool } = await import("@/db/script-client");
const schema = await import("@/db/schema");
const { and, eq, gte, lte } = await import("drizzle-orm");
const { cancelSession, closeSession, collectCash, refundClosedSession, sweepSessions } = await import("@/features/bookings/session-service");
const { cancelMyBooking, markBooking, collectBookingCash } = await import("@/features/bookings/actions");
const { transitionKidsBookingForProvider, cancelKidsBooking } = await import("@/features/kids/booking-service");
const { markWorkshopAttendance, cancelWorkshopEnrollment } = await import("@/features/kids/workshop-service");
const { createPayoutBatch, approvePayoutBatch, startBatchTransfers, markPayoutPaid, failPayout, reversePayout, rejectPayout, cancelPayoutBatch } = await import("@/features/payouts/batches");
const { adminAdjustLedger, adminCreatePayoutBatch, adminMarkPayoutPaid, requestWithdrawal, adminRefundClosedSession } = await import("@/features/payouts/actions");
const { computeVendorBalance, getAdminPayouts } = await import("@/features/payouts/queries");
const { reconcileSessionLedger } = await import("@/features/payouts/session-ledger");
const { addDaysIST, istDateTime } = await import("@/core/time");

const ts = Date.now().toString(36);
const admin = { actor: "admin" as const, userId: "cm-admin" };
let dbAvailable = false;
let seq = 0;

/**
 * A Monday-to-Sunday week (and the three after it) with no payout batch yet,
 * so a rerun on the same database never meets an earlier run's batches.
 */
async function randomWeek() {
  for (;;) {
    const monday = addDaysIST("1971-01-04", 7 * Math.floor(Math.random() * 2500));
    const taken = await scriptDb
      .select({ id: schema.payoutBatches.id })
      .from(schema.payoutBatches)
      .where(and(gte(schema.payoutBatches.periodEnd, addDaysIST(monday, -28)), lte(schema.payoutBatches.periodStart, addDaysIST(monday, 56))))
      .limit(1);
    if (taken.length === 0) return { start: monday, end: addDaysIST(monday, 6), at: (day: number, time = "10:00") => istDateTime(addDaysIST(monday, day), time) };
  }
}

async function makeVendor(commissionBps: number, extra: Partial<typeof schema.vendors.$inferInsert> = {}) {
  const n = seq++;
  const [v] = await scriptDb
    .insert(schema.vendors)
    .values({ slug: `cm-${ts}-${n}`, name: `Class money ${n}`, phone: "+919876500001", upiVpa: `cm${n}@upi`, city: "Ranchi", area: "Morabadi", status: "active", vendorType: "fitness", businessType: "booking", categoryId: "fitness", commissionBps, cancelCutoffHours: 3, ...extra })
    .returning();
  const [customer] = await scriptDb.insert(schema.customers).values({ vendorId: v!.id, name: "Meera", phone: `98765${String(Date.now() + n).slice(-5)}`, society: "Green Park", tower: "A", floor: "3", flat: "301", linkTokenHash: `cm-${ts}-${n}`, userId: currentUser.id }).returning();
  return { vendor: v!, customer: customer! };
}

async function makeBooking(v: Awaited<ReturnType<typeof makeVendor>>, startsAt: Date, o: { online?: boolean; pricePaise?: number; status?: string } = {}) {
  const online = o.online ?? true;
  const pricePaise = o.pricePaise ?? 50000;
  const [b] = await scriptDb
    .insert(schema.bookings)
    .values({
      number: `BK-CM-${ts}-${seq++}`,
      clientKey: crypto.randomUUID(),
      vendorId: v.vendor.id,
      customerId: v.customer.id,
      userId: currentUser.id,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 3600_000),
      mode: "studio",
      pricePaise,
      paymentMode: online ? "online" : "pay_at_session",
      paymentStatus: online ? "paid" : "unpaid",
      status: o.status ?? "confirmed",
      confirmedAt: startsAt,
    })
    .returning();
  if (online) {
    await scriptDb.insert(schema.payments).values({ vendorId: v.vendor.id, customerId: v.customer.id, userId: currentUser.id, purpose: "booking", bookingId: b!.id, amountPaise: pricePaise, razorpayOrderId: `order_cm_${ts}_${seq++}`, razorpayPaymentId: `pay_cm_${ts}_${seq++}`, status: "paid", paidAt: startsAt });
  }
  return b!;
}

const ledgerOf = (vendorId: string) => scriptDb.select().from(schema.vendorLedgerEntries).where(eq(schema.vendorLedgerEntries.vendorId, vendorId));
const bookingRow = async (id: string) => (await scriptDb.select().from(schema.bookings).where(eq(schema.bookings.id, id)))[0]!;
const payoutsOf = (vendorId: string) => scriptDb.select().from(schema.vendorPayouts).where(eq(schema.vendorPayouts.vendorId, vendorId));
const sum = (rows: { amountPaise: number }[]) => rows.reduce((n, r) => n + r.amountPaise, 0);
const provider = (vendorId: string) => ({ actor: "provider" as const, vendorId, userId: "cm-merchant" });

async function setPolicy(values: Partial<typeof schema.platformSettings.$inferInsert>) {
  await scriptDb.insert(schema.platformSettings).values({ id: 1, ...values }).onConflictDoUpdate({ target: schema.platformSettings.id, set: values });
}
const DEFAULTS = { sessionHoldDays: 3, sessionPayoutCycle: "weekly", sessionPayoutMinPaise: 10000, sessionCashCommission: false, sessionLateCancelChargeBps: 10000, sessionNoShowChargeBps: 10000, sessionWorkshopCancelHours: 48, sessionAutoCompleteHours: 72, sessionPaymentFeeBps: 0 };

beforeAll(async () => {
  scriptPool.on("error", () => {});
  try {
    (await scriptPool.connect()).release();
    dbAvailable = true;
  } catch {
    console.warn("No test database; skipping class money flows.");
    return;
  }
  await setPolicy(DEFAULTS);
});

afterAll(async () => {
  if (dbAvailable) await setPolicy(DEFAULTS);
});

describe("online-paid session → attended → earning → payout batch → paid", () => {
  it("posts the earning on hold, pays it in a batch once, and survives every double submit", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(1000); // 10%
    const booking = await makeBooking(v, week.at(0));
    const closedAt = week.at(0, "12:00");

    // Before the session is closed the money is only "pending".
    let balance = await computeVendorBalance(v.vendor.id, 1000);
    expect(balance).toMatchObject({ pendingPaise: 50000, availablePaise: 0, balancePaise: 0 });

    const closed = await closeSession({ kind: "booking", id: booking.id, scope: provider(v.vendor.id), outcome: "attended", now: closedAt });
    expect(closed).toMatchObject({ ok: true, chargedPaise: 50000, refundPaise: 0 });
    // A second tap changes nothing and posts nothing.
    const again = await closeSession({ kind: "booking", id: booking.id, scope: provider(v.vendor.id), outcome: "attended", now: closedAt });
    expect(again.ok).toBe(false);

    const ledger = await ledgerOf(v.vendor.id);
    expect(ledger.map((e) => [e.type, e.amountPaise, e.rateBps]).sort()).toEqual([["commission", -5000, 1000], ["earning", 50000, null]]);
    expect(ledger.every((e) => e.availableAt.getTime() === closedAt.getTime() + 3 * 86_400_000)).toBe(true);
    expect(await bookingRow(booking.id)).toMatchObject({ status: "done", paymentStatus: "paid", closedAt });

    // A batch for the week: cutoff is Monday 00:00 IST after it, the hold ended on Thursday.
    const first = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    expect(first).toMatchObject({ ok: true, created: true });
    if (!first.ok) return;
    const dupe = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    expect(dupe).toMatchObject({ ok: true, created: false, batchId: first.batchId });

    let [payout] = await payoutsOf(v.vendor.id);
    expect(payout).toMatchObject({ status: "draft", amountPaise: 45000, batchId: first.batchId, upiVpa: v.vendor.upiVpa, periodStart: week.start, periodEnd: week.end });
    // The draft reserves the money: nothing left to withdraw, and no second payout can open.
    balance = await computeVendorBalance(v.vendor.id, 1000);
    expect(balance).toMatchObject({ balancePaise: 45000, reservedPaise: 45000, availablePaise: 0, pendingPaise: 0 });
    expect(await requestWithdrawal({ slug: v.vendor.slug })).toMatchObject({ ok: false });

    // Paying before approval is refused.
    expect(await markPayoutPaid({ payoutId: payout!.id, reference: `UTR-${ts}-early`, adminId: "cm-admin" })).toMatchObject({ ok: false });

    expect(await approvePayoutBatch({ batchId: first.batchId, adminId: "cm-admin" })).toMatchObject({ ok: true });
    expect(await approvePayoutBatch({ batchId: first.batchId, adminId: "cm-admin" })).toMatchObject({ ok: false });
    expect(await startBatchTransfers({ batchId: first.batchId, adminId: "cm-admin" })).toMatchObject({ ok: true });

    const utr = `UTR-${ts}-${seq++}`;
    const [paid1, paid2] = await Promise.all([
      markPayoutPaid({ payoutId: payout!.id, reference: utr, adminId: "cm-admin" }),
      markPayoutPaid({ payoutId: payout!.id, reference: utr, adminId: "cm-admin" }),
    ]);
    expect([paid1.ok, paid2.ok].sort()).toEqual([false, true]);

    [payout] = await payoutsOf(v.vendor.id);
    expect(payout).toMatchObject({ status: "paid", reference: utr, processedBy: "cm-admin" });
    const debits = (await ledgerOf(v.vendor.id)).filter((e) => e.type === "payout");
    expect(debits.map((e) => e.amountPaise)).toEqual([-45000]);
    balance = await computeVendorBalance(v.vendor.id, 1000);
    expect(balance).toMatchObject({ balancePaise: 0, availablePaise: 0, reservedPaise: 0, paidOutPaise: 45000, withdrawnPaise: 45000 });

    // The same UTR cannot be recorded on another payout.
    const other = await makeVendor(0);
    const b2 = await makeBooking(other, week.at(1));
    await closeSession({ kind: "booking", id: b2.id, scope: provider(other.vendor.id), outcome: "attended", now: week.at(1, "12:00") });
    const [batchRow] = await scriptDb.select().from(schema.payoutBatches).where(eq(schema.payoutBatches.id, first.batchId));
    // "paid" on a clean database; "processing" when the batch also picked up providers left by earlier runs.
    expect(["paid", "processing"]).toContain(batchRow!.status);
    const next = await createPayoutBatch({ periodStart: addDaysIST(week.start, 7), periodEnd: addDaysIST(week.end, 7), scope: "sessions", adminId: "cm-admin" });
    expect(next.ok).toBe(true);
    if (!next.ok) return;
    await approvePayoutBatch({ batchId: next.batchId, adminId: "cm-admin" });
    const [otherPayout] = await payoutsOf(other.vendor.id);
    expect(otherPayout).toMatchObject({ status: "approved", amountPaise: 50000 });
    expect(await markPayoutPaid({ payoutId: otherPayout!.id, reference: utr, adminId: "cm-admin" })).toMatchObject({ ok: false, error: expect.stringContaining("already recorded") });

    // The audit trail has every step for the first payout.
    const events = await scriptDb.select().from(schema.vendorPayoutEvents).where(eq(schema.vendorPayoutEvents.payoutId, payout!.id));
    expect(events.map((e) => e.action).sort()).toEqual(["approved", "drafted", "paid", "processing"]);

    // The admin list totals each batch from its own payouts.
    const listed = (await getAdminPayouts({ from: week.start, to: week.end })).batches.find((b) => b.batch.id === first.batchId);
    expect(listed!.lines).toBeGreaterThanOrEqual(1);
    expect(listed!.paidPaise).toBe(45000);
    expect(listed!.totalPaise).toBeGreaterThanOrEqual(45000);
  }, 60000);

  it("skips a balance under the minimum, carries it forward, and lets the provider's own action close the session", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(1000);
    const small = await makeBooking(v, week.at(0), { pricePaise: 9000 }); // net ₹81, under the ₹100 minimum
    await closeSession({ kind: "booking", id: small.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(0, "12:00") });
    const a = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    if (a.ok) expect((await payoutsOf(v.vendor.id)).length).toBe(0);

    const second = await makeBooking(v, week.at(8), { pricePaise: 10000 });
    await closeSession({ kind: "booking", id: second.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(8, "12:00") });
    const b = await createPayoutBatch({ periodStart: addDaysIST(week.start, 7), periodEnd: addDaysIST(week.end, 7), scope: "sessions", adminId: "cm-admin" });
    expect(b.ok).toBe(true);
    expect(await payoutsOf(v.vendor.id)).toMatchObject([{ status: "draft", amountPaise: 8100 + 9000 }]);

    // Through the server action at the real clock: a session that started two hours ago.
    const live = await makeBooking(v, new Date(Date.now() - 2 * 3600_000), { pricePaise: 20000 });
    expect(await markBooking({ slug: v.vendor.slug, bookingId: live.id, outcome: "done" })).toMatchObject({ ok: true });
    expect(await markBooking({ slug: v.vendor.slug, bookingId: live.id, outcome: "done" })).toMatchObject({ ok: false });
    const entries = (await ledgerOf(v.vendor.id)).filter((e) => e.sourceId === live.id);
    expect(sum(entries)).toBe(18000);
    expect(entries.every((e) => e.createdBy === "cm-merchant" && e.availableAt.getTime() > Date.now())).toBe(true);
    const balance = await computeVendorBalance(v.vendor.id, 1000);
    expect(balance.onHoldPaise).toBe(18000);
  }, 60000);
});

describe("pay at session → collected → commission receivable", () => {
  it("posts nothing by default; with cash commission on, the fee is netted from the next payout", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(1000);

    // Default policy: RUXs takes nothing on cash sessions.
    const cash0 = await makeBooking(v, week.at(0), { online: false });
    expect(await closeSession({ kind: "booking", id: cash0.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(0, "12:00") })).toMatchObject({ ok: true, cashCollected: true });
    expect(await bookingRow(cash0.id)).toMatchObject({ status: "done", paymentStatus: "paid", collectedAt: week.at(0, "12:00") });
    expect(await ledgerOf(v.vendor.id)).toEqual([]);

    await setPolicy({ sessionCashCommission: true });
    try {
      // Attended but the family has not paid yet: nothing is owed to RUXs until it is collected.
      const cash1 = await makeBooking(v, week.at(1), { online: false, pricePaise: 40000 });
      expect(await closeSession({ kind: "booking", id: cash1.id, scope: provider(v.vendor.id), outcome: "attended", cashCollected: false, now: week.at(1, "12:00") })).toMatchObject({ ok: true, cashCollected: false });
      expect(await bookingRow(cash1.id)).toMatchObject({ status: "done", paymentStatus: "unpaid", collectedAt: null });
      expect(await ledgerOf(v.vendor.id)).toEqual([]);

      const collected = await collectCash({ kind: "booking", id: cash1.id, scope: provider(v.vendor.id), now: week.at(2) });
      expect(collected.ok).toBe(true);
      expect((await collectCash({ kind: "booking", id: cash1.id, scope: provider(v.vendor.id), now: week.at(2) })).ok).toBe(false);
      expect(await bookingRow(cash1.id)).toMatchObject({ paymentStatus: "paid", collectedAt: week.at(2) });
      let ledger = await ledgerOf(v.vendor.id);
      expect(ledger.map((e) => [e.type, e.amountPaise, e.grossPaise])).toEqual([["commission", -4000, 40000]]);
      let balance = await computeVendorBalance(v.vendor.id, 1000);
      expect(balance).toMatchObject({ balancePaise: -4000, availablePaise: 0, owedPaise: 4000 });

      // An online session the same week: the payout is its net minus the cash fee.
      const online = await makeBooking(v, week.at(2), { pricePaise: 50000 });
      await closeSession({ kind: "booking", id: online.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(2, "12:00") });
      const batch = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "all", adminId: "cm-admin" });
      expect(batch.ok).toBe(true);
      expect(await payoutsOf(v.vendor.id)).toMatchObject([{ status: "draft", amountPaise: 45000 - 4000 }]);

      // A no-show on a cash session owes nothing.
      const missed = await makeBooking(v, week.at(3), { online: false });
      expect(await closeSession({ kind: "booking", id: missed.id, scope: provider(v.vendor.id), outcome: "no_show", now: week.at(3, "12:00") })).toMatchObject({ ok: true });
      ledger = await ledgerOf(v.vendor.id);
      expect(ledger.filter((e) => e.sourceId === missed.id)).toEqual([]);
      balance = await computeVendorBalance(v.vendor.id, 1000);
      expect(balance.balancePaise).toBe(41000);
    } finally {
      await setPolicy({ sessionCashCommission: false });
    }
  }, 60000);

  it("the provider's cash action works at the real clock", async () => {
    if (!dbAvailable) return;
    const v = await makeVendor(500);
    const b = await makeBooking(v, new Date(Date.now() - 3 * 3600_000), { online: false });
    expect(await markBooking({ slug: v.vendor.slug, bookingId: b.id, outcome: "done", cashCollected: false })).toMatchObject({ ok: true });
    expect(await bookingRow(b.id)).toMatchObject({ status: "done", paymentStatus: "unpaid" });
    expect(await collectBookingCash({ slug: v.vendor.slug, bookingId: b.id })).toMatchObject({ ok: true });
    expect(await collectBookingCash({ slug: v.vendor.slug, bookingId: b.id })).toMatchObject({ ok: false });
    expect((await bookingRow(b.id)).paymentStatus).toBe("paid");
  }, 30000);
});

describe("cancellations and refunds", () => {
  it("before the cutoff: full refund, nothing earned. Inside it: the late charge is earned. Provider cancel: full refund", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(1000);
    const household = { actor: "household" as const, userId: currentUser.id };

    const early = await makeBooking(v, week.at(2));
    const r1 = await cancelSession({ kind: "booking", id: early.id, scope: household, now: week.at(1) });
    expect(r1).toMatchObject({ ok: true, late: false, refundPaise: 50000, chargedPaise: 0 });
    expect(await bookingRow(early.id)).toMatchObject({ status: "cancelled", cancelledBy: "household", paymentStatus: "refund_due", refundPaise: 50000, cancelledAt: week.at(1) });
    // Cancelling twice is a no-op, not a second refund.
    expect(await cancelSession({ kind: "booking", id: early.id, scope: household, now: week.at(1) })).toMatchObject({ ok: true, already: true });

    const late = await makeBooking(v, week.at(2, "15:00"));
    const r2 = await cancelSession({ kind: "booking", id: late.id, scope: household, now: week.at(2, "13:30") });
    expect(r2).toMatchObject({ ok: true, late: true, refundPaise: 0, chargedPaise: 50000 });
    expect(await bookingRow(late.id)).toMatchObject({ status: "cancelled", cancelledBy: "household", paymentStatus: "paid", refundPaise: 0 });

    await setPolicy({ sessionLateCancelChargeBps: 5000 });
    try {
      const half = await makeBooking(v, week.at(3, "15:00"));
      const r3 = await cancelSession({ kind: "booking", id: half.id, scope: household, now: week.at(3, "14:00") });
      expect(r3).toMatchObject({ ok: true, late: true, refundPaise: 25000, chargedPaise: 25000 });
      expect(await bookingRow(half.id)).toMatchObject({ paymentStatus: "refund_due", refundPaise: 25000 });
    } finally {
      await setPolicy({ sessionLateCancelChargeBps: 10000 });
    }

    const byProvider = await makeBooking(v, week.at(4, "15:00"));
    const r4 = await cancelSession({ kind: "booking", id: byProvider.id, scope: provider(v.vendor.id), now: week.at(4, "14:30") });
    expect(r4).toMatchObject({ ok: true, late: false, refundPaise: 50000 });
    expect(await bookingRow(byProvider.id)).toMatchObject({ cancelledBy: "provider", paymentStatus: "refund_due", refundPaise: 50000 });

    // Another household cannot cancel this one's booking; nobody cancels after the start.
    const mine = await makeBooking(v, week.at(5));
    expect(await cancelSession({ kind: "booking", id: mine.id, scope: { actor: "household", userId: "someone-else" }, now: week.at(4) })).toMatchObject({ ok: false });
    expect(await cancelSession({ kind: "booking", id: mine.id, scope: household, now: week.at(5, "10:30") })).toMatchObject({ ok: false });
    expect(await cancelSession({ kind: "booking", id: mine.id, scope: { actor: "provider", vendorId: "other-vendor", userId: "x" }, now: week.at(4) })).toMatchObject({ ok: false });

    const ledger = await ledgerOf(v.vendor.id);
    // Earned: the full late charge and the half one, each less 10%.
    expect(ledger.filter((e) => e.type === "earning").map((e) => e.amountPaise).sort()).toEqual([25000, 50000]);
    expect(sum(ledger)).toBe(45000 + 22500);

    // A pay-at-session booking cancelled late owes and refunds nothing.
    const cash = await makeBooking(v, week.at(6, "15:00"), { online: false });
    expect(await cancelSession({ kind: "booking", id: cash.id, scope: household, now: week.at(6, "14:30") })).toMatchObject({ ok: true, late: true, refundPaise: 0, chargedPaise: 0 });
    expect(await bookingRow(cash.id)).toMatchObject({ status: "cancelled", paymentStatus: "unpaid", refundPaise: 0 });
  }, 60000);

  it("the household action cancels an upcoming paid booking with a full refund", async () => {
    if (!dbAvailable) return;
    const v = await makeVendor(1000);
    const b = await makeBooking(v, new Date(Date.now() + 2 * 86_400_000));
    expect(await cancelMyBooking({ bookingId: b.id })).toMatchObject({ ok: true, late: false, refundPaise: 50000 });
    expect(await cancelMyBooking({ bookingId: b.id })).toMatchObject({ ok: false });
    expect(await ledgerOf(v.vendor.id)).toEqual([]);
    // Money that will be refunded is no longer "pending" for the provider.
    expect((await computeVendorBalance(v.vendor.id, 1000)).pendingPaise).toBe(0);
  }, 30000);

  it("a no-show keeps the configured share and refunds the rest", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(1000);
    const full = await makeBooking(v, week.at(0));
    expect(await closeSession({ kind: "booking", id: full.id, scope: provider(v.vendor.id), outcome: "no_show", now: week.at(0, "12:00") })).toMatchObject({ ok: true, chargedPaise: 50000, refundPaise: 0 });
    expect(await bookingRow(full.id)).toMatchObject({ status: "no_show", paymentStatus: "paid" });

    await setPolicy({ sessionNoShowChargeBps: 2500 });
    try {
      const part = await makeBooking(v, week.at(1));
      expect(await closeSession({ kind: "booking", id: part.id, scope: provider(v.vendor.id), outcome: "no_show", now: week.at(1, "12:00") })).toMatchObject({ ok: true, chargedPaise: 12500, refundPaise: 37500 });
      expect(await bookingRow(part.id)).toMatchObject({ status: "no_show", paymentStatus: "refund_due", refundPaise: 37500 });
    } finally {
      await setPolicy({ sessionNoShowChargeBps: 10000 });
    }
    expect(sum(await ledgerOf(v.vendor.id))).toBe(45000 + 11250);
  }, 30000);

  it("a refund after the payout reverses the earning; the negative balance is netted from the next payout", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(1000);
    const b = await makeBooking(v, week.at(0));
    await closeSession({ kind: "booking", id: b.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(0, "12:00") });
    const batch = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    expect(batch.ok).toBe(true);
    if (!batch.ok) return;
    await approvePayoutBatch({ batchId: batch.batchId, adminId: "cm-admin" });
    const [payout] = await payoutsOf(v.vendor.id);
    expect(await markPayoutPaid({ payoutId: payout!.id, reference: `UTR-${ts}-${seq++}`, adminId: "cm-admin", now: week.at(8) })).toMatchObject({ ok: true });

    // The household disputes the session a week later: admin refunds it in full.
    const refund = await refundClosedSession({ kind: "booking", id: b.id, scope: admin, reason: "Trainer did not turn up", now: week.at(9) });
    expect(refund).toMatchObject({ ok: true, refundPaise: 50000, reversedPaise: -45000 });
    expect(await refundClosedSession({ kind: "booking", id: b.id, scope: admin, reason: "again", now: week.at(9) })).toMatchObject({ ok: false });
    expect(await bookingRow(b.id)).toMatchObject({ status: "done", paymentStatus: "refund_due", refundPaise: 50000 });

    const ledger = await ledgerOf(v.vendor.id);
    expect(ledger.map((e) => [e.type, e.amountPaise]).sort()).toEqual([["commission", -5000], ["commission_reversal", 5000], ["earning", 50000], ["earning_reversal", -50000], ["payout", -45000]]);
    // No row was changed: the original earning is still there.
    let balance = await computeVendorBalance(v.vendor.id, 1000);
    expect(balance).toMatchObject({ balancePaise: -45000, availablePaise: 0, owedPaise: 45000 });
    expect(await requestWithdrawal({ slug: v.vendor.slug })).toMatchObject({ ok: false });

    // Next week: one session nets ₹450, not enough to clear the debt. Nothing is paid.
    const b2 = await makeBooking(v, week.at(10));
    await closeSession({ kind: "booking", id: b2.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(10, "12:00") });
    await createPayoutBatch({ periodStart: addDaysIST(week.start, 7), periodEnd: addDaysIST(week.end, 7), scope: "sessions", adminId: "cm-admin" });
    expect((await payoutsOf(v.vendor.id)).length).toBe(1);

    // The week after, two more: 3 × ₹450 − ₹450 owed = ₹900.
    const b3 = await makeBooking(v, week.at(15));
    const b4 = await makeBooking(v, week.at(16));
    await closeSession({ kind: "booking", id: b3.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(15, "12:00") });
    await closeSession({ kind: "booking", id: b4.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(16, "12:00") });
    const third = await createPayoutBatch({ periodStart: addDaysIST(week.start, 14), periodEnd: addDaysIST(week.end, 14), scope: "sessions", adminId: "cm-admin" });
    expect(third.ok).toBe(true);
    const drafts = (await payoutsOf(v.vendor.id)).filter((p) => p.status === "draft");
    expect(drafts.map((p) => p.amountPaise)).toEqual([90000]);
    balance = await computeVendorBalance(v.vendor.id, 1000);
    expect(balance).toMatchObject({ balancePaise: 90000, reservedPaise: 90000, availablePaise: 0 });
  }, 60000);

  it("a refund between approval and transfer lowers nothing silently: the transfer is refused", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(0);
    const b = await makeBooking(v, week.at(0));
    await closeSession({ kind: "booking", id: b.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(0, "12:00") });
    const batch = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    if (!batch.ok) throw new Error(batch.error);
    await approvePayoutBatch({ batchId: batch.batchId, adminId: "cm-admin" });
    const [payout] = await payoutsOf(v.vendor.id);
    await refundClosedSession({ kind: "booking", id: b.id, scope: admin, refundPaise: 20000, reason: "Half the session was missed", now: week.at(8) });
    expect(await markPayoutPaid({ payoutId: payout!.id, reference: `UTR-${ts}-${seq++}`, adminId: "cm-admin" })).toMatchObject({ ok: false, error: expect.stringContaining("fell below") });
    expect(await failPayout({ payoutId: payout!.id, reason: "Balance changed", adminId: "cm-admin" })).toMatchObject({ ok: true });
    expect((await ledgerOf(v.vendor.id)).filter((e) => e.type === "payout")).toEqual([]);
    expect(await computeVendorBalance(v.vendor.id, 0)).toMatchObject({ balancePaise: 30000, availablePaise: 30000, reservedPaise: 0 });
    const [batchRow] = await scriptDb.select().from(schema.payoutBatches).where(eq(schema.payoutBatches.id, batch.batchId));
    expect(["failed", "paid", "processing", "approved"]).toContain(batchRow!.status);
  }, 60000);

  it("a refund before approval lowers the draft amount at approval", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(0);
    const b = await makeBooking(v, week.at(0));
    await closeSession({ kind: "booking", id: b.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(0, "12:00") });
    const batch = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    if (!batch.ok) throw new Error(batch.error);
    await refundClosedSession({ kind: "booking", id: b.id, scope: admin, refundPaise: 20000, reason: "Partial", now: week.at(8) });
    await approvePayoutBatch({ batchId: batch.batchId, adminId: "cm-admin" });
    expect(await payoutsOf(v.vendor.id)).toMatchObject([{ status: "approved", amountPaise: 30000 }]);
  }, 60000);
});

describe("payout failures, reversals and manual tools", () => {
  it("a failed transfer frees the money; a reversed one puts it back with a reversing entry", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(0);
    const b = await makeBooking(v, week.at(0), { pricePaise: 30000 });
    await closeSession({ kind: "booking", id: b.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(0, "12:00") });
    const one = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    if (!one.ok) throw new Error(one.error);
    await approvePayoutBatch({ batchId: one.batchId, adminId: "cm-admin" });
    let [payout] = await payoutsOf(v.vendor.id);
    expect(await failPayout({ payoutId: payout!.id, reason: "UPI id not found", adminId: "cm-admin" })).toMatchObject({ ok: true });
    expect(await failPayout({ payoutId: payout!.id, reason: "again", adminId: "cm-admin" })).toMatchObject({ ok: false });
    expect(await computeVendorBalance(v.vendor.id, 0)).toMatchObject({ availablePaise: 30000, reservedPaise: 0 });

    // The next batch picks the same money up again.
    const two = await createPayoutBatch({ periodStart: addDaysIST(week.start, 7), periodEnd: addDaysIST(week.end, 7), scope: "sessions", adminId: "cm-admin" });
    if (!two.ok) throw new Error(two.error);
    await approvePayoutBatch({ batchId: two.batchId, adminId: "cm-admin" });
    payout = (await payoutsOf(v.vendor.id)).find((p) => p.status === "approved");
    expect(payout).toMatchObject({ amountPaise: 30000, batchId: two.batchId });
    expect(await markPayoutPaid({ payoutId: payout!.id, reference: `UTR-${ts}-${seq++}`, adminId: "cm-admin" })).toMatchObject({ ok: true });
    expect(await computeVendorBalance(v.vendor.id, 0)).toMatchObject({ balancePaise: 0, paidOutPaise: 30000 });

    // The bank returns it.
    expect(await reversePayout({ payoutId: payout!.id, reason: "Returned by bank", adminId: "cm-admin" })).toMatchObject({ ok: true });
    expect(await reversePayout({ payoutId: payout!.id, reason: "Returned by bank", adminId: "cm-admin" })).toMatchObject({ ok: false });
    const ledger = await ledgerOf(v.vendor.id);
    expect(ledger.map((e) => [e.type, e.amountPaise]).sort()).toEqual([["earning", 30000], ["payout", -30000], ["payout_reversal", 30000]]);
    expect(await computeVendorBalance(v.vendor.id, 0)).toMatchObject({ balancePaise: 30000, availablePaise: 30000, paidOutPaise: 0 });
  }, 60000);

  it("removing a provider from a draft and cancelling a draft batch release the reservation", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(0);
    const b = await makeBooking(v, week.at(0), { pricePaise: 30000 });
    await closeSession({ kind: "booking", id: b.id, scope: provider(v.vendor.id), outcome: "attended", now: week.at(0, "12:00") });
    const one = await createPayoutBatch({ periodStart: week.start, periodEnd: week.end, scope: "sessions", adminId: "cm-admin" });
    if (!one.ok) throw new Error(one.error);
    const [draft] = await payoutsOf(v.vendor.id);
    expect(await rejectPayout({ payoutId: draft!.id, adminId: "cm-admin", note: "UPI id under review" })).toMatchObject({ ok: true });
    expect(await computeVendorBalance(v.vendor.id, 0)).toMatchObject({ availablePaise: 30000, reservedPaise: 0 });

    const two = await createPayoutBatch({ periodStart: addDaysIST(week.start, 7), periodEnd: addDaysIST(week.end, 7), scope: "sessions", adminId: "cm-admin" });
    if (!two.ok) throw new Error(two.error);
    expect(await cancelPayoutBatch({ batchId: two.batchId, adminId: "cm-admin" })).toMatchObject({ ok: true });
    expect(await cancelPayoutBatch({ batchId: two.batchId, adminId: "cm-admin" })).toMatchObject({ ok: false });
    expect((await payoutsOf(v.vendor.id)).map((p) => p.status).sort()).toEqual(["rejected", "rejected"]);
    // The same period can be drafted again after a cancel.
    const again = await createPayoutBatch({ periodStart: addDaysIST(week.start, 7), periodEnd: addDaysIST(week.end, 7), scope: "sessions", adminId: "cm-admin" });
    expect(again).toMatchObject({ ok: true, created: true });
    if (again.ok) expect(again.batchId).not.toBe(two.batchId);
  }, 60000);

  it("admin actions: batch for a future period is refused, adjustments post once per form key, withdrawal respects the minimum", async () => {
    if (!dbAvailable) return;
    const v = await makeVendor(0);
    expect(await adminCreatePayoutBatch({ periodStart: "2999-01-01", periodEnd: "2999-01-07", scope: "all" })).toMatchObject({ ok: false });
    expect(await adminCreatePayoutBatch({ periodStart: "bad", periodEnd: "2020-01-07", scope: "all" })).toMatchObject({ ok: false });

    const clientKey = crypto.randomUUID();
    const credit = { vendorId: v.vendor.id, direction: "credit", amountRupees: "50", note: "Goodwill for a platform outage", clientKey };
    expect(await adminAdjustLedger(credit)).toMatchObject({ ok: true });
    expect(await adminAdjustLedger(credit)).toMatchObject({ ok: true }); // double submit
    expect((await ledgerOf(v.vendor.id)).map((e) => [e.type, e.amountPaise, e.createdBy])).toEqual([["adjustment", 5000, "cm-admin"]]);
    expect(await adminAdjustLedger({ ...credit, clientKey: crypto.randomUUID(), amountRupees: "0" })).toMatchObject({ ok: false });
    expect(await adminAdjustLedger({ ...credit, clientKey: crypto.randomUUID(), note: "" })).toMatchObject({ ok: false });

    // ₹50 is under the ₹100 minimum.
    expect(await requestWithdrawal({ slug: v.vendor.slug })).toMatchObject({ ok: false, error: expect.stringContaining("minimum") });
    expect(await adminAdjustLedger({ ...credit, clientKey: crypto.randomUUID(), amountRupees: "150" })).toMatchObject({ ok: true });
    const [w1, w2] = await Promise.all([requestWithdrawal({ slug: v.vendor.slug }), requestWithdrawal({ slug: v.vendor.slug })]);
    expect([w1.ok, w2.ok].sort()).toEqual([false, true]);
    const [request] = await payoutsOf(v.vendor.id);
    expect(request).toMatchObject({ status: "requested", amountPaise: 20000 });
    // A debit after the request: the transfer is refused until the request is rejected.
    expect(await adminAdjustLedger({ ...credit, clientKey: crypto.randomUUID(), direction: "debit", amountRupees: "120" })).toMatchObject({ ok: true });
    expect(await adminMarkPayoutPaid({ payoutId: request!.id, reference: `UTR-${ts}-${seq++}` })).toMatchObject({ ok: false });
    expect(await rejectPayout({ payoutId: request!.id, adminId: "cm-admin" })).toMatchObject({ ok: true });
    expect(await computeVendorBalance(v.vendor.id, 0)).toMatchObject({ balancePaise: 8000, availablePaise: 8000 });

    // The append-only trigger refuses edits and deletes.
    const [entry] = await ledgerOf(v.vendor.id);
    await expect(scriptDb.update(schema.vendorLedgerEntries).set({ amountPaise: 1 }).where(eq(schema.vendorLedgerEntries.id, entry!.id)).execute()).rejects.toThrow();
    await expect(scriptDb.delete(schema.vendorLedgerEntries).where(eq(schema.vendorLedgerEntries.id, entry!.id)).execute()).rejects.toThrow();
  }, 60000);

  it("reconcile posts the entries for a prepaid session that was closed without them, once", async () => {
    if (!dbAvailable) return;
    const week = await randomWeek();
    const v = await makeVendor(1000);
    const b = await makeBooking(v, week.at(0), { status: "done" });
    await scriptDb.update(schema.bookings).set({ closedAt: week.at(0, "12:00") }).where(eq(schema.bookings.id, b.id));
    await reconcileSessionLedger(scriptDb, 3);
    await reconcileSessionLedger(scriptDb, 3);
    const ledger = await ledgerOf(v.vendor.id);
    expect(ledger.map((e) => [e.type, e.amountPaise, e.createdBy]).sort()).toEqual([["commission", -5000, "system:reconcile"], ["earning", 50000, "system:reconcile"]]);
    expect(ledger.every((e) => e.availableAt.getTime() === week.at(0, "12:00").getTime() + 3 * 86_400_000)).toBe(true);
    // The admin dispute tool then works on it like on any other session.
    expect(await adminRefundClosedSession({ kind: "booking", id: b.id, refundRupees: "100", reason: "Partial goodwill refund" })).toMatchObject({ ok: true, refundPaise: 10000 });
    expect(sum(await ledgerOf(v.vendor.id))).toBe(45000 - 10000 + 1000);
  }, 30000);
});

describe("kids classes and workshop seats", () => {
  async function kidsSetup() {
    const v = await makeVendor(1000, { vendorType: "kids", categoryId: "kids" });
    await scriptDb.insert(schema.kidsProviderProfiles).values({ vendorId: v.vendor.id, verificationStatus: "approved", safetyReviewStatus: "passed" });
    const [service] = await scriptDb.insert(schema.kidsServices).values({ vendorId: v.vendor.id, categoryId: "stem", title: "Robotics", slug: `cm-robotics-${ts}-${seq++}`, minAge: 5, maxAge: 12, durationMinutes: 60, pricePaise: 40000, materialFeePolicy: "included", materialFeePaise: 0, deliveryModes: ["studio"] }).returning();
    const [child] = await scriptDb.insert(schema.kidsChildren).values({ guardianUserId: currentUser.id, displayName: "Aarav", birthYear: 2018 }).returning();
    return { ...v, service: service!, child: child! };
  }
  async function kidsBooking(k: Awaited<ReturnType<typeof kidsSetup>>, startsAt: Date, o: Partial<typeof schema.kidsServiceBookings.$inferInsert> = {}) {
    const [b] = await scriptDb
      .insert(schema.kidsServiceBookings)
      .values({ number: `KBK-CM-${ts}-${seq++}`, clientKey: crypto.randomUUID(), serviceId: k.service.id, vendorId: k.vendor.id, guardianUserId: currentUser.id, childId: k.child.id, startsAt, endsAt: new Date(startsAt.getTime() + 3600_000), deliveryMode: "studio", priceSnapshotPaise: 40000, bookingStatus: "confirmed", ...o })
      .returning();
    return b!;
  }
  const kidsRow = async (id: string) => (await scriptDb.select().from(schema.kidsServiceBookings).where(eq(schema.kidsServiceBookings.id, id)))[0]!;

  it("request → accept → attended or no-show; cash left due then collected; nothing on the ledger for cash or pass sessions", async () => {
    if (!dbAvailable) return;
    const k = await kidsSetup();
    const past = () => new Date(Date.now() - (3 + seq++) * 3600_000);

    const request = await kidsBooking(k, new Date(Date.now() + 2 * 86_400_000), { bookingStatus: "held" });
    expect(await transitionKidsBookingForProvider({ vendorId: "not-this-vendor", bookingId: request.id, action: "accept" })).toMatchObject({ ok: false });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: request.id, action: "completed" })).toMatchObject({ ok: false });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: request.id, action: "accept" })).toMatchObject({ ok: true });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: request.id, action: "accept" })).toMatchObject({ ok: false });
    expect(await kidsRow(request.id)).toMatchObject({ bookingStatus: "confirmed", confirmedAt: expect.any(Date) });
    // Not started yet: it cannot be closed, but the provider can cancel it.
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: request.id, action: "no_show" })).toMatchObject({ ok: false });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: request.id, action: "cancelled", reason: "Teacher unwell" })).toMatchObject({ ok: true });
    expect(await kidsRow(request.id)).toMatchObject({ bookingStatus: "cancelled", cancelledBy: "provider", cancellationReason: "Teacher unwell" });

    const declined = await kidsBooking(k, new Date(Date.now() + 2 * 86_400_000), { bookingStatus: "held" });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: declined.id, action: "decline" })).toMatchObject({ ok: true });
    expect(await kidsRow(declined.id)).toMatchObject({ bookingStatus: "cancelled", cancelledBy: "provider" });

    const missed = await kidsBooking(k, past());
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: missed.id, action: "no_show" })).toMatchObject({ ok: true });
    expect(await kidsRow(missed.id)).toMatchObject({ bookingStatus: "no_show", paymentStatus: "unpaid", closedAt: expect.any(Date) });

    const due = await kidsBooking(k, past());
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: due.id, action: "collect_cash" })).toMatchObject({ ok: false });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: due.id, action: "completed", cashCollected: false })).toMatchObject({ ok: true });
    expect(await kidsRow(due.id)).toMatchObject({ bookingStatus: "completed", paymentStatus: "unpaid" });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: due.id, action: "collect_cash" })).toMatchObject({ ok: true });
    expect(await kidsRow(due.id)).toMatchObject({ paymentStatus: "paid", collectedAt: expect.any(Date) });

    const pass = await kidsBooking(k, past(), { paymentStatus: "pass_redeemed" });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: pass.id, action: "completed" })).toMatchObject({ ok: true });
    expect(await kidsRow(pass.id)).toMatchObject({ bookingStatus: "completed", paymentStatus: "pass_redeemed" });

    expect(await ledgerOf(k.vendor.id)).toEqual([]);

    // The guardian cancels an upcoming class; a stranger cannot.
    const upcoming = await kidsBooking(k, new Date(Date.now() + 3 * 86_400_000));
    expect(await cancelKidsBooking({ bookingId: upcoming.id, guardianUserId: "someone-else" })).toMatchObject({ ok: false });
    expect(await cancelKidsBooking({ bookingId: upcoming.id, guardianUserId: currentUser.id })).toMatchObject({ ok: true, refundEligible: true });
    expect(await cancelKidsBooking({ bookingId: upcoming.id, guardianUserId: currentUser.id })).toMatchObject({ ok: true, message: expect.any(String) });
    expect(await kidsRow(upcoming.id)).toMatchObject({ bookingStatus: "cancelled", cancelledBy: "household" });
  }, 60000);

  it("a kids class paid online earns on attendance like an adult session, and is refunded when the provider cancels", async () => {
    if (!dbAvailable) return;
    const k = await kidsSetup();
    const paid = await kidsBooking(k, new Date(Date.now() - 4 * 3600_000), { paymentMode: "online", paymentStatus: "paid", materialFeeSnapshotPaise: 5000 });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: paid.id, action: "completed", userId: "cm-merchant" })).toMatchObject({ ok: true });
    const ledger = await ledgerOf(k.vendor.id);
    expect(ledger.map((e) => [e.type, e.sourceKind, e.amountPaise]).sort()).toEqual([["commission", "kids_booking", -4500], ["earning", "kids_booking", 45000]]);

    const upcoming = await kidsBooking(k, new Date(Date.now() + 86_400_000), { paymentMode: "online", paymentStatus: "paid" });
    expect(await transitionKidsBookingForProvider({ vendorId: k.vendor.id, bookingId: upcoming.id, action: "cancelled" })).toMatchObject({ ok: true });
    expect(await kidsRow(upcoming.id)).toMatchObject({ bookingStatus: "cancelled", paymentStatus: "refund_due", refundPaise: 40000 });
    expect((await ledgerOf(k.vendor.id)).length).toBe(2);
  }, 30000);

  it("workshop seat: cancel before the window, attendance from the first day, cash collected", async () => {
    if (!dbAvailable) return;
    const k = await kidsSetup();
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const workshop = async (startDate: string, endDate: string) =>
      (
        await scriptDb
          .insert(schema.kidsWorkshops)
          .values({ vendorId: k.vendor.id, categoryId: "stem", title: "Mini Mars", slug: `cm-mars-${ts}-${seq++}`, minAge: 5, maxAge: 12, startDate, endDate, enrollmentDeadline: new Date(Date.now() - 86_400_000), venueOrMode: "studio", capacity: 10, pricePaise: 80000, publicationState: "published" })
          .returning()
      )[0]!;
    const seat = async (workshopId: string, o: Partial<typeof schema.kidsWorkshopEnrollments.$inferInsert> = {}) =>
      (await scriptDb.insert(schema.kidsWorkshopEnrollments).values({ workshopId, childId: k.child.id, guardianUserId: currentUser.id, priceSnapshotPaise: 80000, ...o }).returning())[0]!;
    const seatRow = async (id: string) => (await scriptDb.select().from(schema.kidsWorkshopEnrollments).where(eq(schema.kidsWorkshopEnrollments.id, id)))[0]!;

    const future = await workshop(addDaysIST(today, 10), addDaysIST(today, 12));
    const s1 = await seat(future.id, { paymentMode: "online", paymentStatus: "paid" });
    expect(await markWorkshopAttendance({ vendorId: k.vendor.id, userId: "cm-merchant", enrollmentId: s1.id, attendance: "attended" })).toMatchObject({ ok: false });
    expect(await cancelWorkshopEnrollment({ enrollmentId: s1.id, guardianUserId: "someone-else" })).toMatchObject({ ok: false });
    expect(await cancelWorkshopEnrollment({ enrollmentId: s1.id, guardianUserId: currentUser.id })).toMatchObject({ ok: true, late: false, refundPaise: 80000 });
    expect(await seatRow(s1.id)).toMatchObject({ status: "cancelled", cancelledBy: "household", paymentStatus: "refund_due", refundPaise: 80000 });

    // Inside the 48-hour window a prepaid seat is charged in full.
    const soon = await workshop(addDaysIST(today, 1), addDaysIST(today, 2));
    const s2 = await seat(soon.id, { paymentMode: "online", paymentStatus: "paid" });
    expect(await cancelWorkshopEnrollment({ enrollmentId: s2.id, guardianUserId: currentUser.id })).toMatchObject({ ok: true, late: true, refundPaise: 0, chargedPaise: 80000 });
    expect(sum(await ledgerOf(k.vendor.id))).toBe(72000);

    // Running now: attendance can be marked; the seat can no longer be cancelled.
    const running = await workshop(addDaysIST(today, -1), addDaysIST(today, 1));
    const s3 = await seat(running.id);
    const [sibling] = await scriptDb.insert(schema.kidsChildren).values({ guardianUserId: currentUser.id, displayName: "Anya", birthYear: 2017 }).returning();
    const s4 = await seat(running.id, { childId: sibling!.id, paymentMode: "online", paymentStatus: "paid" });
    expect(await cancelWorkshopEnrollment({ enrollmentId: s3.id, guardianUserId: currentUser.id })).toMatchObject({ ok: false });
    expect(await markWorkshopAttendance({ vendorId: "other", userId: "x", enrollmentId: s3.id, attendance: "attended" })).toMatchObject({ ok: false });
    expect(await markWorkshopAttendance({ vendorId: k.vendor.id, userId: "cm-merchant", enrollmentId: s3.id, attendance: "attended" })).toMatchObject({ ok: true });
    expect(await markWorkshopAttendance({ vendorId: k.vendor.id, userId: "cm-merchant", enrollmentId: s3.id, attendance: "absent" })).toMatchObject({ ok: false });
    expect(await seatRow(s3.id)).toMatchObject({ status: "confirmed", attendance: "attended", paymentStatus: "paid", collectedAt: expect.any(Date) });
    expect(await markWorkshopAttendance({ vendorId: k.vendor.id, userId: "cm-merchant", enrollmentId: s4.id, attendance: "attended" })).toMatchObject({ ok: true });
    const seatEntries = (await ledgerOf(k.vendor.id)).filter((e) => e.sourceId === s4.id);
    expect(seatEntries.map((e) => [e.type, e.sourceKind, e.amountPaise]).sort()).toEqual([["commission", "kids_enrollment", -8000], ["earning", "kids_enrollment", 80000]]);
  }, 60000);
});

describe("sweep", () => {
  it("expires unanswered requests and stale holds, and auto-completes prepaid sessions nobody closed", async () => {
    if (!dbAvailable) return;
    const v = await makeVendor(1000);
    const old = await makeBooking(v, new Date(Date.now() - 100 * 3600_000));
    const recent = await makeBooking(v, new Date(Date.now() - 5 * 3600_000));
    const cash = await makeBooking(v, new Date(Date.now() - 100 * 3600_000), { online: false });
    const [held] = await scriptDb
      .insert(schema.bookings)
      .values({ number: `BK-CM-${ts}-${seq++}`, clientKey: crypto.randomUUID(), vendorId: v.vendor.id, customerId: v.customer.id, userId: currentUser.id, startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 90_000_000), mode: "studio", pricePaise: 50000, paymentMode: "online", status: "held", heldUntil: new Date(Date.now() - 60_000) })
      .returning();

    const first = await sweepSessions();
    expect(first.autoCompleted).toBeGreaterThanOrEqual(1);
    expect(first.expiredHolds).toBeGreaterThanOrEqual(1);
    await sweepSessions();

    expect(await bookingRow(old.id)).toMatchObject({ status: "done", paymentStatus: "paid", closedAt: expect.any(Date) });
    expect(await bookingRow(recent.id)).toMatchObject({ status: "confirmed" });
    expect(await bookingRow(cash.id)).toMatchObject({ status: "confirmed", paymentStatus: "unpaid" });
    expect(await bookingRow(held!.id)).toMatchObject({ status: "cancelled", cancelledBy: "system" });
    const ledger = await ledgerOf(v.vendor.id);
    expect(ledger.map((e) => [e.type, e.amountPaise, e.createdBy]).sort()).toEqual([["commission", -5000, "system"], ["earning", 50000, "system"]]);
  }, 60000);
});
