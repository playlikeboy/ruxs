import "server-only";
import { and, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bookings,
  consumers,
  customers,
  kidsChildren,
  kidsServiceBookings,
  kidsServices,
  kidsWorkshopEnrollments,
  kidsWorkshops,
  payments,
  payoutBatches,
  services,
  shopOrders,
  vendorLedgerEntries,
  vendorPayoutEvents,
  vendorPayouts,
  vendors,
} from "@/db/schema";
import { requireAdmin, requireVendorAccess } from "@/lib/auth/session";
import { commissionPaise, paymentState } from "@/core/payouts";
import {
  OPEN_PAYOUT_STATUSES,
  batchLineBreakdown,
  buildStatement,
  providerBalance,
  settlementState,
  statementWindow,
  suggestedPeriod,
  type Collections,
  type LedgerEntry,
  type SettlementState,
} from "@/core/provider-ledger";
import { addDaysIST, istDateTime, todayIST } from "@/core/time";
import { isKidsVendorType } from "@/core/vendor-types";
import { getSessionPolicy } from "./policy";

type Reader = Pick<ReturnType<typeof getDb>, "select">;

/**
 * The provider's balance has two parts (docs/CLASS_PAYMENTS_AND_PAYOUTS.md §6):
 *  - order and bill collections, computed from `payments` as before;
 *  - the provider ledger: session earnings, adjustments and payouts.
 * Read in turn, not with Promise.all: callers pass a transaction (one connection).
 */
async function moneyRows(db: Reader, vendorId?: string) {
  const collections = await db
    .select({ vendorId: payments.vendorId, amountPaise: payments.amountPaise, purpose: payments.purpose, orderStatus: shopOrders.status, paidAt: payments.paidAt })
    .from(payments)
    .leftJoin(shopOrders, eq(payments.shopOrderId, shopOrders.id))
    // Session payments are on the ledger; counting them here too would double them.
    .where(and(eq(payments.status, "paid"), ne(payments.purpose, "booking"), vendorId ? eq(payments.vendorId, vendorId) : undefined));
  const upcoming = await db
    .select({ vendorId: bookings.vendorId, amountPaise: bookings.pricePaise })
    .from(bookings)
    .where(and(eq(bookings.status, "confirmed"), eq(bookings.paymentMode, "online"), eq(bookings.paymentStatus, "paid"), vendorId ? eq(bookings.vendorId, vendorId) : undefined));
  const ledger = await db
    .select()
    .from(vendorLedgerEntries)
    .where(vendorId ? eq(vendorLedgerEntries.vendorId, vendorId) : undefined);
  const open = await db
    .select({ vendorId: vendorPayouts.vendorId, amountPaise: vendorPayouts.amountPaise })
    .from(vendorPayouts)
    .where(and(inArray(vendorPayouts.status, OPEN_PAYOUT_STATUSES), vendorId ? eq(vendorPayouts.vendorId, vendorId) : undefined));
  return { collections, upcoming, ledger, open };
}

type Rows = Awaited<ReturnType<typeof moneyRows>>;
export type LedgerRow = Rows["ledger"][number];

export function toCollections(rows: Rows["collections"], upcoming: Rows["upcoming"], commissionBps: number): Collections {
  let settledPaise = 0;
  let pendingPaise = 0;
  for (const p of rows) {
    const state = paymentState(p.purpose as "shop_order" | "dues", p.orderStatus);
    if (state === "settled") settledPaise += p.amountPaise;
    else if (state === "pending") pendingPaise += p.amountPaise;
  }
  for (const b of upcoming) pendingPaise += b.amountPaise;
  return { settledPaise, feePaise: commissionPaise(settledPaise, commissionBps), pendingPaise };
}

function toBalance(rows: Rows, commissionBps: number, now: Date) {
  return providerBalance({
    collections: toCollections(rows.collections, rows.upcoming, commissionBps),
    entries: rows.ledger,
    reservedPaise: rows.open.reduce((n, p) => n + p.amountPaise, 0),
    now,
  });
}

function groupByVendor<T extends { vendorId: string }>(rows: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const list = out.get(row.vendorId);
    if (list) list.push(row);
    else out.set(row.vendorId, [row]);
  }
  return out;
}

/**
 * Balance for one vendor. No auth check: callers must have checked access.
 * Pass a transaction as `database` to read inside it (e.g. under a payout lock).
 */
export async function computeVendorBalance(vendorId: string, commissionBps: number, database?: Reader) {
  return toBalance(await moneyRows(database ?? getDb(), vendorId), commissionBps, new Date());
}

/** Everything a batch needs to price one provider, read inside the caller's transaction. */
export async function readVendorMoney(database: Reader, vendorId: string, commissionBps: number) {
  const rows = await moneyRows(database, vendorId);
  const collections = toCollections(rows.collections, rows.upcoming, commissionBps);
  return { collections, entries: rows.ledger as LedgerEntry[], openPayouts: rows.open.length };
}

/* -------------------------------------------------------------------------- */
/* Per-session breakdown                                                      */
/* -------------------------------------------------------------------------- */

export interface SessionMoneyRow {
  kind: string;
  id: string;
  /** "Robotics trial" or the workshop's title. */
  title: string;
  /** "Aarav (Class 3)" or the client's name. Never a phone number. */
  who: string;
  number: string | null;
  when: Date | null;
  grossPaise: number;
  commissionPaise: number;
  feePaise: number;
  netPaise: number;
  availableAt: Date;
  reversed: boolean;
  state: SettlementState;
}

/** Names and dates for the sessions behind a set of ledger entries. */
async function sessionLabels(db: Reader, entries: LedgerRow[]) {
  const ids = (kind: string) => [...new Set(entries.filter((e) => e.sourceKind === kind && e.sourceId).map((e) => e.sourceId!))];
  const out = new Map<string, { title: string; who: string; number: string | null; when: Date | null }>();
  const adult = ids("booking");
  if (adult.length) {
    const rows = await db
      .select({ id: bookings.id, number: bookings.number, startsAt: bookings.startsAt, title: services.name, who: customers.name })
      .from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .leftJoin(services, eq(bookings.serviceId, services.id))
      .where(inArray(bookings.id, adult));
    for (const r of rows) out.set(`booking:${r.id}`, { title: r.title ?? "Session", who: r.who, number: r.number, when: r.startsAt });
  }
  const kids = ids("kids_booking");
  if (kids.length) {
    const rows = await db
      .select({ id: kidsServiceBookings.id, number: kidsServiceBookings.number, startsAt: kidsServiceBookings.startsAt, title: kidsServices.title, child: kidsChildren.displayName, cls: kidsChildren.schoolClass })
      .from(kidsServiceBookings)
      .innerJoin(kidsChildren, eq(kidsServiceBookings.childId, kidsChildren.id))
      .leftJoin(kidsServices, eq(kidsServiceBookings.serviceId, kidsServices.id))
      .where(inArray(kidsServiceBookings.id, kids));
    for (const r of rows) out.set(`kids_booking:${r.id}`, { title: r.title ?? "Class", who: r.cls ? `${r.child} (${r.cls})` : r.child, number: r.number, when: r.startsAt });
  }
  const seats = ids("kids_enrollment");
  if (seats.length) {
    const rows = await db
      .select({ id: kidsWorkshopEnrollments.id, title: kidsWorkshops.title, startDate: kidsWorkshops.startDate, child: kidsChildren.displayName })
      .from(kidsWorkshopEnrollments)
      .innerJoin(kidsWorkshops, eq(kidsWorkshopEnrollments.workshopId, kidsWorkshops.id))
      .innerJoin(kidsChildren, eq(kidsWorkshopEnrollments.childId, kidsChildren.id))
      .where(inArray(kidsWorkshopEnrollments.id, seats));
    for (const r of rows) out.set(`kids_enrollment:${r.id}`, { title: r.title, who: r.child, number: null, when: new Date(`${r.startDate}T12:00:00+05:30`) });
  }
  return out;
}

type PayoutRow = typeof vendorPayouts.$inferSelect;

/** A payout covered every entry available by its cutoff; legacy rows used the moment they were requested. */
function coverage(payouts: PayoutRow[]) {
  return payouts.map((p) => ({ status: p.status, cutoffAt: p.cutoffAt ?? p.processedAt ?? p.requestedAt }));
}

async function sessionRows(db: Reader, entries: LedgerRow[], payouts: PayoutRow[], from: Date, to: Date, now: Date): Promise<SessionMoneyRow[]> {
  const statement = buildStatement(entries, from, to);
  const labels = await sessionLabels(db, entries);
  const covered = coverage(payouts);
  return statement.sessions
    .map((s) => {
      const label = labels.get(`${s.sourceKind}:${s.sourceId}`);
      return {
        kind: s.sourceKind,
        id: s.sourceId,
        title: label?.title ?? "Session",
        who: label?.who ?? "",
        number: label?.number ?? null,
        when: label?.when ?? s.at,
        grossPaise: s.grossPaise,
        commissionPaise: s.commissionPaise,
        feePaise: s.feePaise,
        netPaise: s.netPaise,
        availableAt: s.availableAt,
        reversed: s.reversed,
        state: settlementState(s, covered, now),
      };
    })
    .sort((a, b) => (b.when?.getTime() ?? 0) - (a.when?.getTime() ?? 0));
}

const EPOCH = new Date(0);
const FOREVER = new Date(8.64e15);

/** YYYY-MM for the statement picker; anything else falls back to this month (IST). */
export function statementMonth(raw: string | undefined, today = todayIST()): { month: string; from: string; to: string } {
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : today.slice(0, 7);
  const from = `${month}-01`;
  const next = addDaysIST(from, 32).slice(0, 7) + "-01";
  return { month, from, to: addDaysIST(next, -1) };
}

/**
 * Order and bill money settled before `cutoff`, net of the RUXs fee. The fee is
 * taken on the running total, so a period is always "by its end" minus "by its start".
 */
function collectionsNetBefore(rows: Rows["collections"], commissionBps: number, cutoff: Date): number {
  let settled = 0;
  for (const p of rows) {
    if (paymentState(p.purpose as "shop_order" | "dues", p.orderStatus) !== "settled") continue;
    if ((p.paidAt ?? EPOCH).getTime() < cutoff.getTime()) settled += p.amountPaise;
  }
  return settled - commissionPaise(settled, commissionBps);
}

async function statementFor(db: Reader, money: { rows: Rows; commissionBps: number }, payouts: PayoutRow[], month: { from: string; to: string }, now: Date) {
  const entries = money.rows.ledger;
  const window = statementWindow(month.from, month.to);
  const ledger = buildStatement(entries, window.from, window.to);
  const rows = await sessionRows(db, entries, payouts, window.from, window.to, now);
  const byEntry = new Map(payouts.map((p) => [p.id, p]));
  // Payouts also send order and bill money, so the statement carries it too.
  const collectedBefore = collectionsNetBefore(money.rows.collections, money.commissionBps, window.from);
  const collectionsPaise = collectionsNetBefore(money.rows.collections, money.commissionBps, window.to) - collectedBefore;
  const statement = { ...ledger, openingPaise: ledger.openingPaise + collectedBefore, closingPaise: ledger.closingPaise + collectedBefore + collectionsPaise };
  return {
    ...statement,
    /** Order and bill payments settled in the period, net of the RUXs fee. */
    collectionsPaise,
    rows,
    payoutLines: statement.payouts.map((e) => ({ at: e.createdAt, amountPaise: e.amountPaise, type: e.type, reference: byEntry.get((e as LedgerRow).sourceId ?? "")?.reference ?? null })),
    adjustmentLines: statement.adjustments.map((e) => ({ at: e.createdAt, amountPaise: e.amountPaise, note: e.notes ?? "" })),
  };
}

/** The merchant Earnings page: balance, next payout, per-class money, payouts and a monthly statement. */
export async function getVendorEarnings(slug: string, monthParam?: string) {
  const access = await requireVendorAccess(slug, ["owner", "staff"]);
  const db = getDb();
  const now = new Date();
  const month = statementMonth(monthParam);
  const [rows, policy, payouts, recent] = await Promise.all([
    moneyRows(db, access.vendorId),
    getSessionPolicy(db),
    db.select().from(vendorPayouts).where(eq(vendorPayouts.vendorId, access.vendorId)).orderBy(desc(vendorPayouts.requestedAt)),
    db
      .select({ payment: payments, customerName: customers.name, orderNumber: shopOrders.number, orderStatus: shopOrders.status })
      .from(payments)
      .innerJoin(customers, eq(payments.customerId, customers.id))
      .leftJoin(shopOrders, eq(payments.shopOrderId, shopOrders.id))
      .where(and(eq(payments.vendorId, access.vendorId), eq(payments.status, "paid"), ne(payments.purpose, "booking")))
      .orderBy(desc(payments.paidAt))
      .limit(30),
  ]);
  const balance = toBalance(rows, access.vendor.commissionBps, now);
  const sessions = (await sessionRows(db, rows.ledger, payouts, EPOCH, FOREVER, now)).slice(0, 60);
  const statement = await statementFor(db, { rows, commissionBps: access.vendor.commissionBps }, payouts, month, now);
  const openPayout = payouts.find((p) => (OPEN_PAYOUT_STATUSES as string[]).includes(p.status)) ?? null;
  // The next weekly batch covers the period that ends on the coming Sunday.
  const lastClosed = suggestedPeriod(policy.payoutCycle, todayIST(now));
  const collections = toCollections(rows.collections, rows.upcoming, access.vendor.commissionBps);
  return {
    access,
    policy,
    balance,
    collections,
    sessions,
    payouts,
    recent,
    statement,
    month,
    openPayout,
    lastClosed,
    hasSessions: rows.ledger.some((e) => e.sourceKind !== "payout") || isKidsVendorType(access.vendor.vendorType) || access.vendor.businessType === "booking",
  };
}

/* -------------------------------------------------------------------------- */
/* Admin                                                                      */
/* -------------------------------------------------------------------------- */

export const PAYOUT_SCOPES = ["all", "classes", "sessions", "delivery"] as const;
export type PayoutScope = (typeof PAYOUT_SCOPES)[number];

/** Which providers a batch scope or the admin filter covers. */
export function inPayoutScope(scope: PayoutScope, vendor: { vendorType: string; businessType: string }): boolean {
  if (scope === "all") return true;
  const kids = isKidsVendorType(vendor.vendorType);
  if (scope === "classes") return kids;
  if (scope === "sessions") return !kids && vendor.businessType === "booking";
  return !kids && vendor.businessType !== "booking";
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const BATCH_STATUSES = ["draft", "approved", "processing", "paid", "failed", "cancelled"];

/** Reads the admin Payouts filters from the URL; anything unknown is dropped. */
export function parsePayoutFilters(sp: Record<string, string | string[] | undefined>) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const scope = one(sp.scope);
  const status = one(sp.status);
  const from = one(sp.from);
  const to = one(sp.to);
  return {
    scope: (PAYOUT_SCOPES as readonly string[]).includes(scope ?? "") ? (scope as PayoutScope) : ("all" as PayoutScope),
    status: BATCH_STATUSES.includes(status ?? "") ? status : undefined,
    from: from && DAY.test(from) ? from : undefined,
    to: to && DAY.test(to) ? to : undefined,
  };
}

export async function getAdminPayouts(filter: { scope?: PayoutScope; status?: string; from?: string; to?: string } = {}) {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const scope = filter.scope ?? "all";
  const [allVendors, requests, refunds, bookingRefunds, kidsRefunds, seatRefunds, batches, policy] = await Promise.all([
    db
      .select({ id: vendors.id, name: vendors.name, slug: vendors.slug, upiVpa: vendors.upiVpa, commissionBps: vendors.commissionBps, vendorType: vendors.vendorType, businessType: vendors.businessType })
      .from(vendors)
      .orderBy(vendors.name),
    db
      .select({ payout: vendorPayouts, vendorName: vendors.name, upiVpa: vendors.upiVpa })
      .from(vendorPayouts)
      .innerJoin(vendors, eq(vendorPayouts.vendorId, vendors.id))
      .orderBy(desc(vendorPayouts.requestedAt))
      .limit(100),
    db
      .select({ order: shopOrders, vendorName: vendors.name, payment: payments })
      .from(shopOrders)
      .innerJoin(vendors, eq(shopOrders.vendorId, vendors.id))
      .innerJoin(payments, and(eq(payments.shopOrderId, shopOrders.id), eq(payments.status, "paid")))
      .where(inArray(shopOrders.paymentStatus, ["refund_due"]))
      .orderBy(desc(shopOrders.updatedAt)),
    db
      .select({ booking: bookings, vendorName: vendors.name, payment: payments })
      .from(bookings)
      .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
      .innerJoin(payments, and(eq(payments.bookingId, bookings.id), eq(payments.status, "paid")))
      .where(eq(bookings.paymentStatus, "refund_due"))
      .orderBy(desc(bookings.updatedAt)),
    db
      .select({ id: kidsServiceBookings.id, number: kidsServiceBookings.number, refundPaise: kidsServiceBookings.refundPaise, reason: kidsServiceBookings.cancellationReason, vendorName: vendors.name })
      .from(kidsServiceBookings)
      .innerJoin(vendors, eq(kidsServiceBookings.vendorId, vendors.id))
      .where(eq(kidsServiceBookings.paymentStatus, "refund_due")),
    db
      .select({ id: kidsWorkshopEnrollments.id, title: kidsWorkshops.title, refundPaise: kidsWorkshopEnrollments.refundPaise, reason: kidsWorkshopEnrollments.cancellationReason, vendorName: vendors.name })
      .from(kidsWorkshopEnrollments)
      .innerJoin(kidsWorkshops, eq(kidsWorkshopEnrollments.workshopId, kidsWorkshops.id))
      .innerJoin(vendors, eq(kidsWorkshops.vendorId, vendors.id))
      .where(eq(kidsWorkshopEnrollments.paymentStatus, "refund_due")),
    db
      .select({
        batch: payoutBatches,
        // Table names are written out: drizzle drops the table prefix in a one-table select,
        // which would turn the correlation into vendor_payouts.id = vendor_payouts.batch_id.
        lines: sql<number>`(select count(*)::int from vendor_payouts vp where vp.batch_id = payout_batches.id and vp.status not in ('rejected', 'failed'))`,
        totalPaise: sql<number>`(select coalesce(sum(vp.amount_paise), 0)::int from vendor_payouts vp where vp.batch_id = payout_batches.id and vp.status not in ('rejected', 'failed'))`,
        paidPaise: sql<number>`(select coalesce(sum(vp.amount_paise), 0)::int from vendor_payouts vp where vp.batch_id = payout_batches.id and vp.status = 'paid')`,
      })
      .from(payoutBatches)
      .where(
        and(
          filter.status ? eq(payoutBatches.status, filter.status) : undefined,
          filter.scope && filter.scope !== "all" ? eq(payoutBatches.scope, filter.scope) : undefined,
          // Any batch whose period overlaps the chosen dates.
          filter.from ? gte(payoutBatches.periodEnd, filter.from) : undefined,
          filter.to ? lte(payoutBatches.periodStart, filter.to) : undefined
        )
      )
      .orderBy(desc(payoutBatches.periodEnd), desc(payoutBatches.createdAt))
      .limit(60),
    getSessionPolicy(db),
  ]);
  // A handful of queries for every vendor's balance instead of several per vendor.
  const rows = await moneyRows(db);
  const by = { collections: groupByVendor(rows.collections), upcoming: groupByVendor(rows.upcoming), ledger: groupByVendor(rows.ledger), open: groupByVendor(rows.open) };
  const balances = allVendors
    .filter((v) => inPayoutScope(scope, v))
    .map((v) => ({
      vendor: v,
      balance: toBalance({ collections: by.collections.get(v.id) ?? [], upcoming: by.upcoming.get(v.id) ?? [], ledger: by.ledger.get(v.id) ?? [], open: by.open.get(v.id) ?? [] }, v.commissionBps, now),
    }));
  return { balances, requests, refunds, bookingRefunds, kidsRefunds, seatRefunds, batches, policy, suggested: suggestedPeriod(policy.payoutCycle, todayIST(now)), scope };
}

/** One batch with its payout rows, each provider's statement for the period, and the audit trail. */
export async function getPayoutBatch(batchId: string) {
  await requireAdmin();
  const db = getDb();
  const [batch] = await db.select().from(payoutBatches).where(eq(payoutBatches.id, batchId)).limit(1);
  if (!batch) return null;
  const [lines, events] = await Promise.all([
    db
      .select({ payout: vendorPayouts, vendorName: vendors.name, vendorSlug: vendors.slug, vendorType: vendors.vendorType, currentUpi: vendors.upiVpa })
      .from(vendorPayouts)
      .innerJoin(vendors, eq(vendorPayouts.vendorId, vendors.id))
      .where(eq(vendorPayouts.batchId, batchId))
      .orderBy(vendors.name),
    db.select().from(vendorPayoutEvents).where(eq(vendorPayoutEvents.batchId, batchId)).orderBy(desc(vendorPayoutEvents.createdAt)).limit(200),
  ]);
  const vendorIds = lines.map((l) => l.payout.vendorId);
  const ledger = vendorIds.length ? await db.select().from(vendorLedgerEntries).where(inArray(vendorLedgerEntries.vendorId, vendorIds)) : [];
  const byVendor = groupByVendor(ledger);
  const periodStart = istDateTime(batch.periodStart, "00:00");
  const withStatement = lines.map((l) => ({
    ...l,
    period: batchLineBreakdown({ entries: byVendor.get(l.payout.vendorId) ?? [], periodStart, cutoff: batch.cutoffAt, draftedAt: l.payout.requestedAt, amountPaise: l.payout.amountPaise }),
  }));
  return { batch, lines: withStatement, events };
}

/** Admin view of one provider: balance, statement for a month, raw ledger and payouts. */
export async function getProviderStatement(vendorId: string, monthParam?: string) {
  await requireAdmin();
  const db = getDb();
  const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  if (!vendor) return null;
  const now = new Date();
  const month = statementMonth(monthParam);
  const [rows, payouts, policy] = await Promise.all([
    moneyRows(db, vendorId),
    db.select().from(vendorPayouts).where(eq(vendorPayouts.vendorId, vendorId)).orderBy(desc(vendorPayouts.requestedAt)),
    getSessionPolicy(db),
  ]);
  const balance = toBalance(rows, vendor.commissionBps, now);
  const statement = await statementFor(db, { rows, commissionBps: vendor.commissionBps }, payouts, month, now);
  const ledger = [...rows.ledger].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 200);
  return { vendor, balance, collections: toCollections(rows.collections, rows.upcoming, vendor.commissionBps), statement, month, payouts, ledger, policy };
}

/** The household's name for a kids session, for admin refund lists. Never a phone number. */
export async function guardianNames(userIds: string[]) {
  if (userIds.length === 0) return new Map<string, string>();
  const rows = await getDb().select({ userId: consumers.userId, name: consumers.name }).from(consumers).where(inArray(consumers.userId, userIds));
  return new Map(rows.map((r) => [r.userId, r.name]));
}
