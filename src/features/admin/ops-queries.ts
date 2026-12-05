import "server-only";

import { and, asc, count, desc, eq, exists, gte, ilike, inArray, like, lt, ne, or, sql, sum, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bookings,
  consumers,
  customers,
  kidsChildren,
  kidsProviderProfiles,
  kidsServiceBookings,
  kidsReviews,
  kidsServices,
  kidsWorkshops,
  ledgerEntries,
  payments,
  platformAdmins,
  products,
  services,
  shopOrderItems,
  shopOrders,
  storeAuditLog,
  subscriptions,
  supportTickets,
  vendorApplications,
  vendorPayouts,
  vendors,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { todayIST } from "@/core/time";
import { STUCK_PLACED_MINUTES, istDayRange, pageCount } from "@/core/admin-lists";
import { shopChargeKey, shopPaymentKey } from "@/core/ledger";
import { OPS_AUDIT_ENTITIES } from "./ops-audit";

const OPEN_ORDER = ["placed", "accepted", "out_for_delivery"];

/** ILIKE pattern for a free-text search; escapes %, _ and \ so they match literally. */
function containsPattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
}

function paging(page: number | undefined, limit: number | undefined, fallback = 20) {
  const p = Math.max(1, Math.floor(Number.isFinite(page) ? page! : 1));
  const l = Math.max(1, Math.min(100, Math.floor(Number.isFinite(limit) ? limit! : fallback)));
  return { page: p, limit: l };
}

/** Open orders nobody is moving: unaccepted for too long, or past their delivery day. */
function stuckOrderWhere(now: Date, today: string) {
  return or(
    and(eq(shopOrders.status, "placed"), lt(shopOrders.createdAt, new Date(now.getTime() - STUCK_PLACED_MINUTES * 60_000))),
    and(inArray(shopOrders.status, OPEN_ORDER), lt(shopOrders.deliverOn, today))
  );
}

/** The overview's "Needs action" queue and today's numbers (IST day). */
export async function getAdminActionQueue() {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const today = todayIST(now);
  const dayStart = new Date(today + "T00:00:00+05:30");
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const n = { n: count() };

  const [
    [newApplications],
    [pendingVendors],
    [kidsToVet],
    [openTickets],
    [urgentTickets],
    [stuckOrders],
    [orderRefunds],
    [bookingRefunds],
    [failedPayments],
    [unpaidOnline],
    [openPayouts],
    [ordersToday],
    [deliveredToday],
    [bookingsToday],
    [householdsToday],
    [ticketsToday],
  ] = await Promise.all([
    db.select(n).from(vendorApplications).where(eq(vendorApplications.status, "new")),
    db.select(n).from(vendors).where(eq(vendors.status, "pending")),
    // Kids providers parents can't see yet: active store, but not approved with a passed safety review.
    db
      .select(n)
      .from(vendors)
      .leftJoin(kidsProviderProfiles, eq(vendors.id, kidsProviderProfiles.vendorId))
      .where(
        and(
          eq(vendors.status, "active"),
          like(vendors.vendorType, "kids%"),
          sql`(${kidsProviderProfiles.vendorId} is null or (${kidsProviderProfiles.verificationStatus} = 'pending' or (${kidsProviderProfiles.verificationStatus} = 'approved' and ${kidsProviderProfiles.safetyReviewStatus} = 'pending')))`
        )
      ),
    db.select(n).from(supportTickets).where(inArray(supportTickets.status, ["open", "in_progress"])),
    db.select(n).from(supportTickets).where(and(inArray(supportTickets.status, ["open", "in_progress"]), eq(supportTickets.priority, "urgent"))),
    db.select(n).from(shopOrders).where(stuckOrderWhere(now, today)),
    db.select(n).from(shopOrders).where(eq(shopOrders.paymentStatus, "refund_due")),
    db.select(n).from(bookings).where(eq(bookings.paymentStatus, "refund_due")),
    db.select(n).from(payments).where(and(eq(payments.status, "failed"), gte(payments.createdAt, weekAgo))),
    db.select(n).from(shopOrders).where(eq(shopOrders.status, "awaiting_payment")),
    db.select(n).from(vendorPayouts).where(eq(vendorPayouts.status, "requested")),
    db
      .select({ n: count(), total: sum(shopOrders.totalPaise) })
      .from(shopOrders)
      .where(and(gte(shopOrders.createdAt, dayStart), sql`${shopOrders.status} not in ('awaiting_payment', 'cancelled', 'rejected')`)),
    db.select(n).from(shopOrders).where(and(eq(shopOrders.status, "delivered"), gte(shopOrders.deliveredAt, dayStart))),
    db
      .select(n)
      .from(bookings)
      .where(and(gte(bookings.startsAt, dayStart), lt(bookings.startsAt, new Date(dayStart.getTime() + 86_400_000)), inArray(bookings.status, ["confirmed", "done"]))),
    db.select(n).from(consumers).where(gte(consumers.createdAt, dayStart)),
    db.select(n).from(supportTickets).where(gte(supportTickets.createdAt, dayStart)),
  ]);

  return {
    queue: {
      newApplications: newApplications?.n ?? 0,
      pendingVendors: pendingVendors?.n ?? 0,
      kidsToVet: kidsToVet?.n ?? 0,
      openTickets: openTickets?.n ?? 0,
      urgentTickets: urgentTickets?.n ?? 0,
      stuckOrders: stuckOrders?.n ?? 0,
      orderRefunds: orderRefunds?.n ?? 0,
      bookingRefunds: bookingRefunds?.n ?? 0,
      failedPayments: failedPayments?.n ?? 0,
      unpaidOnline: unpaidOnline?.n ?? 0,
      openPayouts: openPayouts?.n ?? 0,
    },
    today: {
      date: today,
      orders: ordersToday?.n ?? 0,
      orderValuePaise: Number(ordersToday?.total ?? 0),
      delivered: deliveredToday?.n ?? 0,
      bookings: bookingsToday?.n ?? 0,
      households: householdsToday?.n ?? 0,
      tickets: ticketsToday?.n ?? 0,
    },
  };
}

/** Stores for a filter dropdown, by name. */
export async function getAdminVendorOptions(kind?: "booking") {
  await requireAdmin();
  const db = getDb();
  const rows = await db
    .select({ id: vendors.id, name: vendors.name, area: vendors.area, vendorType: vendors.vendorType })
    .from(vendors)
    .orderBy(asc(vendors.name))
    .limit(500);
  if (kind === "booking") return rows.filter((v) => ["fitness", "physio", "mehndi"].includes(v.vendorType));
  return rows;
}

export interface AdminOrderFilters {
  status?: string;
  vendorId?: string;
  payment?: string; // cod, monthly_bill, online, refund_due, failed
  from?: string; // YYYY-MM-DD, placed on or after (IST)
  to?: string;
  stuck?: boolean;
  q?: string;
  page?: number;
  limit?: number;
}

export async function getAdminOrders(filters: AdminOrderFilters = {}) {
  await requireAdmin();
  const db = getDb();
  const { page, limit } = paging(filters.page, filters.limit);
  const now = new Date();

  const where: (SQL | undefined)[] = [];
  if (filters.status) where.push(eq(shopOrders.status, filters.status));
  if (filters.vendorId) where.push(eq(shopOrders.vendorId, filters.vendorId));
  if (filters.payment === "refund_due") where.push(eq(shopOrders.paymentStatus, "refund_due"));
  else if (filters.payment === "failed") {
    where.push(exists(db.select({ one: sql`1` }).from(payments).where(and(eq(payments.shopOrderId, shopOrders.id), eq(payments.status, "failed")))));
  } else if (filters.payment) where.push(eq(shopOrders.paymentMode, filters.payment));
  const { start, end } = istDayRange(filters.from, filters.to);
  if (start) where.push(gte(shopOrders.createdAt, start));
  if (end) where.push(lt(shopOrders.createdAt, end));
  if (filters.stuck) where.push(stuckOrderWhere(now, todayIST(now)));
  if (filters.q?.trim()) {
    const term = containsPattern(filters.q.trim());
    where.push(or(ilike(shopOrders.number, term), ilike(vendors.name, term), ilike(customers.name, term), ilike(customers.phone, term), ilike(shopOrders.address, term)));
  }
  const whereClause = and(...where);

  const base = () =>
    db
      .select({ n: count(), total: sum(shopOrders.totalPaise) })
      .from(shopOrders)
      .innerJoin(vendors, eq(shopOrders.vendorId, vendors.id))
      .innerJoin(customers, eq(shopOrders.customerId, customers.id))
      .where(whereClause);

  const [[totals], rows] = await Promise.all([
    base(),
    db
      .select({ order: shopOrders, vendorName: vendors.name, vendorSlug: vendors.slug, customerName: customers.name })
      .from(shopOrders)
      .innerJoin(vendors, eq(shopOrders.vendorId, vendors.id))
      .innerJoin(customers, eq(shopOrders.customerId, customers.id))
      .where(whereClause)
      .orderBy(desc(shopOrders.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);

  const ids = rows.map((r) => r.order.id);
  const items = ids.length ? await db.select().from(shopOrderItems).where(inArray(shopOrderItems.orderId, ids)) : [];
  const total = totals?.n ?? 0;
  return {
    orders: rows.map((r) => ({ ...r, items: items.filter((i) => i.orderId === r.order.id) })),
    total,
    totalPaise: Number(totals?.total ?? 0),
    totalPages: pageCount(total, limit),
    page,
    limit,
  };
}

/** Everything about one app order: lines, store, household, payments, ledger lines and tickets. */
export async function getAdminOrderDetail(orderId: string) {
  await requireAdmin();
  const db = getDb();
  const [row] = await db
    .select({
      order: shopOrders,
      vendor: { id: vendors.id, name: vendors.name, slug: vendors.slug, phone: vendors.phone, area: vendors.area, city: vendors.city },
      customer: { id: customers.id, name: customers.name, phone: customers.phone, userId: customers.userId },
    })
    .from(shopOrders)
    .innerJoin(vendors, eq(shopOrders.vendorId, vendors.id))
    .innerJoin(customers, eq(shopOrders.customerId, customers.id))
    .where(eq(shopOrders.id, orderId))
    .limit(1);
  if (!row) return null;

  const [items, paymentRows, ledger, tickets] = await Promise.all([
    db.select().from(shopOrderItems).where(eq(shopOrderItems.orderId, orderId)),
    db.select().from(payments).where(eq(payments.shopOrderId, orderId)).orderBy(asc(payments.createdAt)),
    db
      .select()
      .from(ledgerEntries)
      .where(inArray(ledgerEntries.idempotencyKey, [shopChargeKey(orderId), shopPaymentKey(orderId)]))
      .orderBy(asc(ledgerEntries.createdAt)),
    db
      .select({ id: supportTickets.id, number: supportTickets.number, subject: supportTickets.subject, status: supportTickets.status })
      .from(supportTickets)
      .where(eq(supportTickets.orderId, orderId))
      .orderBy(desc(supportTickets.createdAt)),
  ]);
  return { ...row, items, payments: paymentRows, ledger, tickets };
}

export interface AdminBookingFilters {
  status?: string;
  vendorId?: string;
  from?: string; // session day (IST)
  to?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export async function getAdminBookingList(filters: AdminBookingFilters = {}) {
  await requireAdmin();
  const db = getDb();
  const { page, limit } = paging(filters.page, filters.limit);

  const where: (SQL | undefined)[] = [];
  if (filters.status === "refund_due") where.push(eq(bookings.paymentStatus, "refund_due"));
  else if (filters.status) where.push(eq(bookings.status, filters.status));
  if (filters.vendorId) where.push(eq(bookings.vendorId, filters.vendorId));
  const { start, end } = istDayRange(filters.from, filters.to);
  if (start) where.push(gte(bookings.startsAt, start));
  if (end) where.push(lt(bookings.startsAt, end));
  if (filters.q?.trim()) {
    const term = containsPattern(filters.q.trim());
    where.push(or(ilike(bookings.number, term), ilike(vendors.name, term), ilike(customers.name, term), ilike(customers.phone, term), ilike(services.name, term)));
  }
  const whereClause = and(...where);

  const [[totalRow], rows] = await Promise.all([
    db
      .select({ n: count() })
      .from(bookings)
      .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .leftJoin(services, eq(bookings.serviceId, services.id))
      .where(whereClause),
    db
      .select({ booking: bookings, vendorName: vendors.name, vendorSlug: vendors.slug, customerName: customers.name, serviceName: services.name })
      .from(bookings)
      .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .leftJoin(services, eq(bookings.serviceId, services.id))
      .where(whereClause)
      .orderBy(desc(bookings.startsAt))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);
  const total = totalRow?.n ?? 0;
  return { rows, total, totalPages: pageCount(total, limit), page, limit };
}

/** One booking with its provider, household, service and admin actions taken on it. */
export async function getAdminBookingDetail(bookingId: string) {
  await requireAdmin();
  const db = getDb();
  const [row] = await db
    .select({
      booking: bookings,
      vendor: { id: vendors.id, name: vendors.name, slug: vendors.slug, phone: vendors.phone, area: vendors.area, city: vendors.city, cancelCutoffHours: vendors.cancelCutoffHours },
      customer: { id: customers.id, name: customers.name, phone: customers.phone, userId: customers.userId },
      serviceName: services.name,
    })
    .from(bookings)
    .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
    .innerJoin(customers, eq(bookings.customerId, customers.id))
    .leftJoin(services, eq(bookings.serviceId, services.id))
    .where(eq(bookings.id, bookingId))
    .limit(1);
  if (!row) return null;
  const tickets = await db
    .select({ id: supportTickets.id, number: supportTickets.number, subject: supportTickets.subject, status: supportTickets.status })
    .from(supportTickets)
    .where(eq(supportTickets.bookingId, bookingId))
    .orderBy(desc(supportTickets.createdAt));
  return { ...row, tickets };
}

export interface AdminHouseholdFilters {
  q?: string;
  area?: string;
  page?: number;
  limit?: number;
}

export async function getAdminHouseholdList(filters: AdminHouseholdFilters = {}) {
  await requireAdmin();
  const db = getDb();
  const { page, limit } = paging(filters.page, filters.limit, 25);

  const pattern = filters.q?.trim() ? containsPattern(filters.q.trim()) : null;
  const whereClause = and(
    filters.area ? eq(consumers.area, filters.area) : undefined,
    pattern
      ? or(
          ilike(consumers.name, pattern),
          ilike(consumers.phone, pattern),
          ilike(consumers.email, pattern),
          ilike(consumers.flat, pattern),
          ilike(consumers.society, pattern),
          ilike(consumers.area, pattern),
          ilike(consumers.city, pattern)
        )
      : undefined
  );

  const [[totalRow], people, areas] = await Promise.all([
    db.select({ n: count() }).from(consumers).where(whereClause),
    db
      .select()
      .from(consumers)
      .where(whereClause)
      .orderBy(desc(consumers.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ area: consumers.area, city: consumers.city, n: count() }).from(consumers).groupBy(consumers.area, consumers.city).orderBy(asc(consumers.area)).limit(300),
  ]);

  const userIds = people.map((p) => p.userId);
  const [orderCounts, storeCounts] = userIds.length
    ? await Promise.all([
        db.select({ userId: shopOrders.userId, n: count() }).from(shopOrders).where(inArray(shopOrders.userId, userIds)).groupBy(shopOrders.userId),
        db.select({ userId: customers.userId, n: count() }).from(customers).where(inArray(customers.userId, userIds)).groupBy(customers.userId),
      ])
    : [[], []];
  const orders = new Map(orderCounts.map((r) => [r.userId, r.n]));
  const stores = new Map(storeCounts.map((r) => [r.userId, r.n]));

  const total = totalRow?.n ?? 0;
  return {
    people: people.map((p) => ({ ...p, orders: orders.get(p.userId) ?? 0, stores: stores.get(p.userId) ?? 0 })),
    areas,
    total,
    totalPages: pageCount(total, limit),
    page,
    limit,
  };
}

/** One household's full picture: profile, stores, plans, orders, sessions, children and tickets. */
export async function getAdminHousehold(userId: string) {
  await requireAdmin();
  const db = getDb();
  const [profile] = await db.select().from(consumers).where(eq(consumers.userId, userId)).limit(1);
  if (!profile) return null;
  const today = todayIST();

  const [stores, orders, [orderStats], sessionRows, kidsRows, children, tickets, plans] = await Promise.all([
    db
      .select({ customerId: customers.id, vendorId: vendors.id, vendorName: vendors.name, vendorSlug: vendors.slug, since: customers.createdAt })
      .from(customers)
      .innerJoin(vendors, eq(customers.vendorId, vendors.id))
      .where(eq(customers.userId, userId))
      .orderBy(asc(vendors.name)),
    db
      .select({ order: shopOrders, vendorName: vendors.name })
      .from(shopOrders)
      .innerJoin(vendors, eq(shopOrders.vendorId, vendors.id))
      .where(eq(shopOrders.userId, userId))
      .orderBy(desc(shopOrders.createdAt))
      .limit(25),
    db
      .select({ n: count(), delivered: sql<number>`count(*) filter (where ${shopOrders.status} = 'delivered')::int`, spent: sql<string>`coalesce(sum(${shopOrders.totalPaise}) filter (where ${shopOrders.status} = 'delivered'), 0)` })
      .from(shopOrders)
      .where(eq(shopOrders.userId, userId)),
    db
      .select({ booking: bookings, vendorName: vendors.name, serviceName: services.name })
      .from(bookings)
      .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
      .leftJoin(services, eq(bookings.serviceId, services.id))
      .where(eq(bookings.userId, userId))
      .orderBy(desc(bookings.startsAt))
      .limit(25),
    db
      .select({ booking: kidsServiceBookings, vendorName: vendors.name, serviceTitle: kidsServices.title, childName: kidsChildren.displayName })
      .from(kidsServiceBookings)
      .innerJoin(vendors, eq(kidsServiceBookings.vendorId, vendors.id))
      .leftJoin(kidsServices, eq(kidsServiceBookings.serviceId, kidsServices.id))
      .leftJoin(kidsChildren, eq(kidsServiceBookings.childId, kidsChildren.id))
      .where(eq(kidsServiceBookings.guardianUserId, userId))
      .orderBy(desc(kidsServiceBookings.startsAt))
      .limit(25),
    db.select().from(kidsChildren).where(eq(kidsChildren.guardianUserId, userId)).orderBy(asc(kidsChildren.createdAt)),
    db.select().from(supportTickets).where(eq(supportTickets.userId, userId)).orderBy(desc(supportTickets.createdAt)).limit(25),
    db
      .select({ plan: subscriptions, vendorName: vendors.name, productName: products.name })
      .from(subscriptions)
      .innerJoin(customers, eq(subscriptions.customerId, customers.id))
      .innerJoin(vendors, eq(subscriptions.vendorId, vendors.id))
      .leftJoin(products, eq(subscriptions.productId, products.id))
      .where(eq(customers.userId, userId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(25),
  ]);

  // What the household owes each store: the ledger is the source of truth.
  const customerIds = stores.map((s) => s.customerId);
  const balances = customerIds.length
    ? await db.select({ customerId: ledgerEntries.customerId, balance: sum(ledgerEntries.amountPaise) }).from(ledgerEntries).where(inArray(ledgerEntries.customerId, customerIds)).groupBy(ledgerEntries.customerId)
    : [];
  const due = new Map(balances.map((b) => [b.customerId, Number(b.balance ?? 0)]));

  return {
    profile,
    stores: stores.map((s) => ({ ...s, balancePaise: due.get(s.customerId) ?? 0 })),
    orders,
    orderStats: { count: orderStats?.n ?? 0, delivered: Number(orderStats?.delivered ?? 0), spentPaise: Number(orderStats?.spent ?? 0) },
    sessions: sessionRows,
    kidsBookings: kidsRows,
    children,
    tickets,
    plans: plans.map((p) => ({ ...p, active: !p.plan.endsOn || p.plan.endsOn >= today })),
  };
}

export interface AdminTicketFilters {
  status?: string; // one status, or "active" for open + in progress
  priority?: string;
  category?: string;
  /** A platform admin's id, or "none" for unassigned tickets. */
  assigneeId?: string;
  q?: string;
  page?: number;
  limit?: number;
}

/** Who owns a ticket: the latest "ticket.assign" row in the activity log (null = unassigned). */
const ticketAssigneeId = sql<string | null>`(select a.data->>'assigneeId' from store_audit_log a where a.entity = 'ticket' and a.entity_id = ${supportTickets.id} and a.action = 'ticket.assign' order by a.created_at desc limit 1)`;
const ticketAssignee = sql<string | null>`(select a.data->>'assignee' from store_audit_log a where a.entity = 'ticket' and a.entity_id = ${supportTickets.id} and a.action = 'ticket.assign' order by a.created_at desc limit 1)`;

export async function getAdminTicketList(filters: AdminTicketFilters = {}) {
  await requireAdmin();
  const db = getDb();
  const { page, limit } = paging(filters.page, filters.limit);

  const where: (SQL | undefined)[] = [];
  if (filters.status === "active") where.push(inArray(supportTickets.status, ["open", "in_progress"]));
  else if (filters.status) where.push(eq(supportTickets.status, filters.status));
  if (filters.priority) where.push(eq(supportTickets.priority, filters.priority));
  if (filters.category) where.push(eq(supportTickets.category, filters.category));
  if (filters.assigneeId === "none") where.push(sql`${ticketAssigneeId} is null`);
  else if (filters.assigneeId) where.push(sql`${ticketAssigneeId} = ${filters.assigneeId}`);
  if (filters.q?.trim()) {
    const term = containsPattern(filters.q.trim());
    where.push(
      or(ilike(supportTickets.number, term), ilike(supportTickets.subject, term), ilike(supportTickets.userName, term), ilike(supportTickets.userPhone, term), ilike(supportTickets.vendorName, term))
    );
  }
  const whereClause = and(...where);

  const [[totalRow], statusRows, rows] = await Promise.all([
    db.select({ n: count() }).from(supportTickets).where(whereClause),
    db.select({ status: supportTickets.status, n: count() }).from(supportTickets).groupBy(supportTickets.status),
    db
      .select({ ticket: supportTickets, orderNumber: shopOrders.number, bookingNumber: bookings.number, assigneeId: ticketAssigneeId, assignee: ticketAssignee })
      .from(supportTickets)
      .leftJoin(shopOrders, eq(supportTickets.orderId, shopOrders.id))
      .leftJoin(bookings, eq(supportTickets.bookingId, bookings.id))
      .where(whereClause)
      // Most urgent first, then oldest waiting first within a priority for open work.
      .orderBy(sql`case ${supportTickets.status} when 'open' then 0 when 'in_progress' then 1 else 2 end`, sql`case ${supportTickets.priority} when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`, desc(supportTickets.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);
  const total = totalRow?.n ?? 0;
  return {
    tickets: rows.map((r) => ({ ...r.ticket, orderNumber: r.orderNumber, bookingNumber: r.bookingNumber, assigneeId: r.assigneeId, assignee: r.assignee })),
    counts: Object.fromEntries(statusRows.map((r) => [r.status, r.n])) as Record<string, number>,
    total,
    totalPages: pageCount(total, limit),
    page,
    limit,
  };
}

/** Quick search across the things an operator looks up by name, phone or number. */
export async function adminQuickSearch(q: string) {
  await requireAdmin();
  const needle = q.trim();
  if (needle.length < 2) return null;
  const db = getDb();
  const term = containsPattern(needle);
  const LIMIT = 8;

  const [vendorRows, householdRows, orderRows, bookingRows, ticketRows] = await Promise.all([
    db
      .select({ id: vendors.id, name: vendors.name, slug: vendors.slug, area: vendors.area, city: vendors.city, status: vendors.status })
      .from(vendors)
      .where(or(ilike(vendors.name, term), ilike(vendors.slug, term), ilike(vendors.phone, term), ilike(vendors.loginId, term)))
      .orderBy(asc(vendors.name))
      .limit(LIMIT),
    db
      .select({ userId: consumers.userId, name: consumers.name, phone: consumers.phone, society: consumers.society, area: consumers.area })
      .from(consumers)
      .where(or(ilike(consumers.name, term), ilike(consumers.phone, term), ilike(consumers.email, term), ilike(consumers.society, term)))
      .orderBy(desc(consumers.createdAt))
      .limit(LIMIT),
    db
      .select({ id: shopOrders.id, number: shopOrders.number, status: shopOrders.status, totalPaise: shopOrders.totalPaise, vendorName: vendors.name, customerName: customers.name })
      .from(shopOrders)
      .innerJoin(vendors, eq(shopOrders.vendorId, vendors.id))
      .innerJoin(customers, eq(shopOrders.customerId, customers.id))
      .where(or(ilike(shopOrders.number, term), ilike(customers.name, term), ilike(customers.phone, term)))
      .orderBy(desc(shopOrders.createdAt))
      .limit(LIMIT),
    db
      .select({ id: bookings.id, number: bookings.number, status: bookings.status, startsAt: bookings.startsAt, vendorName: vendors.name, customerName: customers.name })
      .from(bookings)
      .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .where(or(ilike(bookings.number, term), ilike(customers.name, term), ilike(customers.phone, term)))
      .orderBy(desc(bookings.startsAt))
      .limit(LIMIT),
    db
      .select({ id: supportTickets.id, number: supportTickets.number, subject: supportTickets.subject, status: supportTickets.status, userName: supportTickets.userName })
      .from(supportTickets)
      .where(or(ilike(supportTickets.number, term), ilike(supportTickets.subject, term), ilike(supportTickets.userName, term), ilike(supportTickets.userPhone, term)))
      .orderBy(desc(supportTickets.createdAt))
      .limit(LIMIT),
  ]);
  return { vendors: vendorRows, households: householdRows, orders: orderRows, bookings: bookingRows, tickets: ticketRows };
}

/** Kids providers for the vetting queue: only stores whose type is a kids type. */
export async function getAdminKidsProviders() {
  await requireAdmin();
  const db = getDb();
  return db
    .select({
      vendor: { id: vendors.id, name: vendors.name, slug: vendors.slug, area: vendors.area, status: vendors.status, vendorType: vendors.vendorType },
      profile: kidsProviderProfiles,
    })
    .from(vendors)
    .leftJoin(kidsProviderProfiles, eq(vendors.id, kidsProviderProfiles.vendorId))
    .where(and(like(vendors.vendorType, "kids%"), ne(vendors.status, "suspended")))
    .orderBy(asc(vendors.name));
}

/** Platform admins an operator can hand a ticket to. `isMe` marks the signed-in admin. */
export async function getAdminAssignees() {
  const { user } = await requireAdmin();
  const rows = await getDb().select().from(platformAdmins).orderBy(asc(platformAdmins.createdAt));
  const myEmail = user.primaryEmailVerified ? user.primaryEmail?.toLowerCase() : undefined;
  return rows.map((a) => ({
    id: a.id,
    label: a.email ?? `Admin ${a.userId?.slice(0, 8) ?? ""}`,
    isMe: a.userId === user.id || (!!myEmail && a.email === myEmail),
  }));
}

/** Who an activity row's actor is, as far as RUXs knows: an admin's email, else a short id. */
async function actorNames(userIds: string[]) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return new Map<string, string>();
  const rows = await getDb().select({ userId: platformAdmins.userId, email: platformAdmins.email }).from(platformAdmins).where(inArray(platformAdmins.userId, ids));
  return new Map(rows.filter((r) => r.userId && r.email).map((r) => [r.userId!, r.email!]));
}

function withActors<T extends { actorUserId: string }>(rows: T[], names: Map<string, string>) {
  return rows.map((r) => ({ ...r, actor: names.get(r.actorUserId) ?? (r.actorUserId === "system" ? "System" : `Admin ${r.actorUserId.slice(0, 8)}`) }));
}

/** The admin actions recorded against one thing (an order, a household, a ticket…), newest first. */
export async function getAdminEntityActivity(entity: (typeof OPS_AUDIT_ENTITIES)[number], entityId: string, limit = 30) {
  await requireAdmin();
  const rows = await getDb()
    .select()
    .from(storeAuditLog)
    .where(and(eq(storeAuditLog.entity, entity), eq(storeAuditLog.entityId, entityId)))
    .orderBy(desc(storeAuditLog.createdAt))
    .limit(limit);
  return withActors(rows, await actorNames(rows.map((r) => r.actorUserId)));
}

/** Entities the admin console writes to the activity log (vendor rows come from the vendor pages). */
export const ADMIN_ACTIVITY_ENTITIES = [...OPS_AUDIT_ENTITIES, "vendor", "application"] as const;

/** /admin/activity: every recorded admin action in the console, newest first. */
export async function getAdminActivity(filters: { entity?: string; page?: number; limit?: number } = {}) {
  await requireAdmin();
  const db = getDb();
  const { page, limit } = paging(filters.page, filters.limit, 40);
  const entities = filters.entity && (ADMIN_ACTIVITY_ENTITIES as readonly string[]).includes(filters.entity) ? [filters.entity] : [...ADMIN_ACTIVITY_ENTITIES];
  const whereClause = inArray(storeAuditLog.entity, entities);
  const [[totalRow], rows] = await Promise.all([
    db.select({ n: count() }).from(storeAuditLog).where(whereClause),
    db
      .select()
      .from(storeAuditLog)
      .where(whereClause)
      .orderBy(desc(storeAuditLog.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
  ]);
  const total = totalRow?.n ?? 0;
  return { rows: withActors(rows, await actorNames(rows.map((r) => r.actorUserId))), total, totalPages: pageCount(total, limit), page, limit };
}

/** Kids Zone console: providers to vet, what they list, passes and parent reviews. */
export async function getAdminKidsConsole() {
  await requireAdmin();
  const db = getDb();
  const [providers, classes, workshops, reviews] = await Promise.all([
    getAdminKidsProviders(),
    db
      .select({ id: kidsServices.id, title: kidsServices.title, pricePaise: kidsServices.pricePaise, isActive: kidsServices.isActive, vendorName: vendors.name, vendorSlug: vendors.slug })
      .from(kidsServices)
      .innerJoin(vendors, eq(kidsServices.vendorId, vendors.id))
      .where(sql`${kidsServices.archivedAt} is null`)
      .orderBy(asc(vendors.name), asc(kidsServices.title))
      .limit(300),
    db
      .select({ id: kidsWorkshops.id, title: kidsWorkshops.title, pricePaise: kidsWorkshops.pricePaise, state: kidsWorkshops.publicationState, startDate: kidsWorkshops.startDate, vendorName: vendors.name, vendorSlug: vendors.slug })
      .from(kidsWorkshops)
      .innerJoin(vendors, eq(kidsWorkshops.vendorId, vendors.id))
      .where(ne(kidsWorkshops.publicationState, "archived"))
      .orderBy(desc(kidsWorkshops.startDate))
      .limit(300),
    db
      .select({ review: kidsReviews, vendor: { name: vendors.name, slug: vendors.slug } })
      .from(kidsReviews)
      .innerJoin(vendors, eq(kidsReviews.vendorId, vendors.id))
      .orderBy(desc(kidsReviews.createdAt))
      .limit(100),
  ]);
  return { providers, classes, workshops, reviews };
}
