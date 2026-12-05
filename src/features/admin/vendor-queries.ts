import "server-only";

import { and, count, desc, eq, gte, inArray, isNull, ne, or, sql, sum } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bookings,
  categories,
  customers,
  invoices,
  kidsProviderProfiles,
  kidsServiceBookings,
  kidsServices,
  kidsWorkshops,
  ledgerEntries,
  payments,
  platformAdmins,
  products,
  services,
  shopOrders,
  storeAuditLog,
  subscriptions,
  supportTickets,
  vendorApplications,
  vendorInvites,
  vendorMembers,
  vendorPayouts,
  vendorReviews,
  vendors,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { hexclave } from "@/lib/auth/hexclave";
import { addDaysIST, todayIST } from "@/core/time";
import { summaryFromTotals } from "@/core/ratings";
import { canUseModule, toVendorType } from "@/core/vendor-types";
import { computeVendorBalance } from "@/features/payouts/queries";
import { PROFILE_FIELDS, type FieldValues } from "@/features/vendor-types/fields";
import { readTypeProfile } from "@/features/vendor-types/tables";

/** Start of the IST day 30 days ago: the window behind every "30d" figure on the vendor page. */
function since30d() {
  return new Date(addDaysIST(todayIST(), -30) + "T00:00:00+05:30");
}

const n = (v: unknown) => Number(v ?? 0);

/**
 * Header and summary strip for /admin/vendors/[id]. Every figure is read from
 * the database; "30d" means since the start of the IST day 30 days ago.
 */
export async function getAdminVendorSummary(vendorId: string) {
  await requireAdmin();
  const db = getDb();
  const [vendor] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  if (!vendor) return null;
  const since = since30d();
  const today = todayIST();

  const [
    [category],
    [shop30],
    [shopSales],
    [planSales],
    [book30],
    [bookSales],
    [kids30],
    [kidsSales],
    [plans],
    [households],
    [tickets],
    [reviews],
    balance,
  ] = await Promise.all([
    vendor.categoryId ? db.select({ label: categories.label }).from(categories).where(eq(categories.id, vendor.categoryId)).limit(1) : Promise.resolve([]),
    db.select({ n: count() }).from(shopOrders).where(and(eq(shopOrders.vendorId, vendorId), gte(shopOrders.createdAt, since), ne(shopOrders.status, "awaiting_payment"))),
    db.select({ total: sum(shopOrders.totalPaise) }).from(shopOrders).where(and(eq(shopOrders.vendorId, vendorId), eq(shopOrders.status, "delivered"), gte(shopOrders.deliveredAt, since))),
    // Plan deliveries charged to the ledger; app orders on a monthly bill are keyed "shop:…" and already counted above.
    db
      .select({ total: sum(ledgerEntries.amountPaise) })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.vendorId, vendorId), eq(ledgerEntries.type, "delivery"), gte(ledgerEntries.createdAt, since), sql`${ledgerEntries.idempotencyKey} not like 'shop:%'`)),
    db.select({ n: count() }).from(bookings).where(and(eq(bookings.vendorId, vendorId), gte(bookings.createdAt, since), ne(bookings.status, "held"))),
    db.select({ total: sum(bookings.pricePaise) }).from(bookings).where(and(eq(bookings.vendorId, vendorId), eq(bookings.status, "done"), gte(bookings.startsAt, since))),
    db.select({ n: count() }).from(kidsServiceBookings).where(and(eq(kidsServiceBookings.vendorId, vendorId), gte(kidsServiceBookings.createdAt, since), ne(kidsServiceBookings.bookingStatus, "held"))),
    db
      .select({ total: sql<string>`coalesce(sum(${kidsServiceBookings.priceSnapshotPaise} + ${kidsServiceBookings.materialFeeSnapshotPaise}), 0)` })
      .from(kidsServiceBookings)
      .where(and(eq(kidsServiceBookings.vendorId, vendorId), eq(kidsServiceBookings.bookingStatus, "completed"), gte(kidsServiceBookings.startsAt, since))),
    db.select({ n: count() }).from(subscriptions).where(and(eq(subscriptions.vendorId, vendorId), or(isNull(subscriptions.endsOn), gte(subscriptions.endsOn, today)))),
    db.select({ n: count() }).from(customers).where(eq(customers.vendorId, vendorId)),
    db.select({ n: count() }).from(supportTickets).where(and(eq(supportTickets.vendorId, vendorId), inArray(supportTickets.status, ["open", "in_progress"]))),
    db
      .select({ n: count(), total: sum(vendorReviews.rating) })
      .from(vendorReviews)
      .where(and(eq(vendorReviews.vendorId, vendorId), eq(vendorReviews.isHidden, false))),
    computeVendorBalance(vendorId, vendor.commissionBps),
  ]);

  return {
    vendor,
    categoryLabel: category?.label ?? null,
    summary: {
      shopOrders30d: shop30?.n ?? 0,
      bookings30d: (book30?.n ?? 0) + (kids30?.n ?? 0),
      activePlans: plans?.n ?? 0,
      households: households?.n ?? 0,
      // Delivered app orders + plan deliveries + completed sessions.
      sales30dPaise: n(shopSales?.total) + n(planSales?.total) + n(bookSales?.total) + n(kidsSales?.total),
      availablePayoutPaise: balance.availablePaise,
      requestedPayoutPaise: balance.requestedPaise,
      openTickets: tickets?.n ?? 0,
      rating: summaryFromTotals(n(reviews?.total), reviews?.n ?? 0),
    },
    balance,
  };
}

export type AdminVendorSummary = NonNullable<Awaited<ReturnType<typeof getAdminVendorSummary>>>;

/** Who an audit row's actor is, as far as RUXs knows: an admin's email, else a short id. */
async function actorNames(userIds: string[]) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return new Map<string, string>();
  const rows = await getDb().select({ userId: platformAdmins.userId, email: platformAdmins.email }).from(platformAdmins).where(inArray(platformAdmins.userId, ids));
  return new Map(rows.filter((r) => r.userId && r.email).map((r) => [r.userId!, r.email!]));
}

async function auditRows(vendorId: string, opts: { notesOnly?: boolean; limit: number }) {
  const db = getDb();
  const rows = await db
    .select()
    .from(storeAuditLog)
    .where(and(eq(storeAuditLog.entity, "vendor"), eq(storeAuditLog.entityId, vendorId), opts.notesOnly ? eq(storeAuditLog.action, "vendor.note") : undefined))
    .orderBy(desc(storeAuditLog.createdAt))
    .limit(opts.limit);
  const names = await actorNames(rows.map((r) => r.actorUserId));
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    data: r.data,
    createdAt: r.createdAt,
    actor: names.get(r.actorUserId) ?? (r.actorUserId === "system" ? "System" : `Admin ${r.actorUserId.slice(0, 8)}`),
  }));
}

export type VendorAuditRow = Awaited<ReturnType<typeof auditRows>>[number];

/** Overview tab: internal notes, the latest admin actions and the application this store came from. */
export async function getAdminVendorOverview(vendorId: string) {
  await requireAdmin();
  const db = getDb();
  const [notes, recent, [application], [items], [serviceItems], [kidsItems]] = await Promise.all([
    auditRows(vendorId, { notesOnly: true, limit: 30 }),
    auditRows(vendorId, { limit: 5 }),
    db
      .select({ id: vendorApplications.id, ownerName: vendorApplications.ownerName, email: vendorApplications.email, adminNotes: vendorApplications.adminNotes, createdAt: vendorApplications.createdAt })
      .from(vendorApplications)
      .where(eq(vendorApplications.vendorId, vendorId))
      .limit(1),
    db.select({ n: count() }).from(products).where(and(eq(products.vendorId, vendorId), isNull(products.archivedAt))),
    db.select({ n: count() }).from(services).where(and(eq(services.vendorId, vendorId), isNull(services.archivedAt))),
    db.select({ n: count() }).from(kidsServices).where(and(eq(kidsServices.vendorId, vendorId), isNull(kidsServices.archivedAt))),
  ]);
  return { notes, recent, application: application ?? null, liveItems: (items?.n ?? 0) + (serviceItems?.n ?? 0) + (kidsItems?.n ?? 0) };
}

/** Activity tab: every recorded admin action on this store, newest first. */
export async function getAdminVendorActivity(vendorId: string) {
  await requireAdmin();
  return auditRows(vendorId, { limit: 100 });
}

/** Catalogue tab: everything the store lists, archived items included, whatever table its type uses. */
export async function getAdminVendorCatalogue(vendorId: string) {
  await requireAdmin();
  const db = getDb();
  const [productRows, serviceRows, kidsServiceRows, workshopRows] = await Promise.all([
    db.select().from(products).where(eq(products.vendorId, vendorId)).orderBy(products.section, products.name),
    db.select().from(services).where(eq(services.vendorId, vendorId)).orderBy(services.sort, services.name),
    db.select().from(kidsServices).where(eq(kidsServices.vendorId, vendorId)).orderBy(kidsServices.title),
    db.select().from(kidsWorkshops).where(eq(kidsWorkshops.vendorId, vendorId)).orderBy(desc(kidsWorkshops.startDate)),
  ]);
  return {
    products: productRows.map((p) => ({ kind: "product" as const, id: p.id, name: p.name, detail: [p.section, p.shift].filter(Boolean).join(" · "), pricePaise: p.pricePaise, live: p.isAvailable, archived: p.archivedAt != null })),
    services: serviceRows.map((s) => ({ kind: "service" as const, id: s.id, name: s.name, detail: `${s.durationMinutes} min · ${s.modes.join(", ")}`, pricePaise: s.pricePaise, live: s.isActive, archived: s.archivedAt != null })),
    kidsServices: kidsServiceRows.map((s) => ({ kind: "kids_service" as const, id: s.id, name: s.title, detail: `Ages ${s.minAge}–${s.maxAge} · ${s.durationMinutes} min`, pricePaise: s.pricePaise, live: s.isActive, archived: s.archivedAt != null })),
    workshops: workshopRows.map((w) => ({ kind: "kids_workshop" as const, id: w.id, name: w.title, detail: `${w.startDate} to ${w.endDate} · ${w.capacity} seats`, pricePaise: w.pricePaise, live: w.publicationState === "published", archived: w.publicationState === "archived" })),
  };
}

export type AdminCatalogueItem = Awaited<ReturnType<typeof getAdminVendorCatalogue>>["products" | "services" | "kidsServices" | "workshops"][number];

/** Orders tab: the latest 10 app orders, sessions and kids bookings, plus counts by status. */
export async function getAdminVendorOrders(vendorId: string) {
  await requireAdmin();
  const db = getDb();
  const [orderRows, orderCounts, bookingRows, bookingCounts, kidsRows] = await Promise.all([
    db
      .select({ id: shopOrders.id, number: shopOrders.number, status: shopOrders.status, paymentMode: shopOrders.paymentMode, paymentStatus: shopOrders.paymentStatus, totalPaise: shopOrders.totalPaise, deliverOn: shopOrders.deliverOn, createdAt: shopOrders.createdAt, customerName: customers.name })
      .from(shopOrders)
      .innerJoin(customers, eq(shopOrders.customerId, customers.id))
      .where(eq(shopOrders.vendorId, vendorId))
      .orderBy(desc(shopOrders.createdAt))
      .limit(10),
    db.select({ status: shopOrders.status, n: count() }).from(shopOrders).where(eq(shopOrders.vendorId, vendorId)).groupBy(shopOrders.status),
    db
      .select({ id: bookings.id, number: bookings.number, status: bookings.status, paymentStatus: bookings.paymentStatus, pricePaise: bookings.pricePaise, startsAt: bookings.startsAt, customerName: customers.name, serviceName: services.name })
      .from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .leftJoin(services, eq(bookings.serviceId, services.id))
      .where(eq(bookings.vendorId, vendorId))
      .orderBy(desc(bookings.startsAt))
      .limit(10),
    db.select({ status: bookings.status, n: count() }).from(bookings).where(eq(bookings.vendorId, vendorId)).groupBy(bookings.status),
    db
      .select({ id: kidsServiceBookings.id, number: kidsServiceBookings.number, status: kidsServiceBookings.bookingStatus, paymentStatus: kidsServiceBookings.paymentStatus, pricePaise: kidsServiceBookings.priceSnapshotPaise, startsAt: kidsServiceBookings.startsAt, serviceName: kidsServices.title })
      .from(kidsServiceBookings)
      .leftJoin(kidsServices, eq(kidsServiceBookings.serviceId, kidsServices.id))
      .where(eq(kidsServiceBookings.vendorId, vendorId))
      .orderBy(desc(kidsServiceBookings.startsAt))
      .limit(10),
  ]);
  return { orders: orderRows, orderCounts, bookings: bookingRows, bookingCounts, kidsBookings: kidsRows };
}

/** Households tab: this store's customers, newest first, with their order and active-plan counts. */
export async function getAdminVendorHouseholds(vendorId: string, page = 1, limit = 25) {
  await requireAdmin();
  const db = getDb();
  const today = todayIST();
  const [[totalRow]] = await Promise.all([db.select({ n: count() }).from(customers).where(eq(customers.vendorId, vendorId))]);
  const total = totalRow?.n ?? 0;
  const totalPages = Math.ceil(total / limit) || 1;
  const current = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const rows = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone, society: customers.society, tower: customers.tower, flat: customers.flat, userId: customers.userId, createdAt: customers.createdAt })
    .from(customers)
    .where(eq(customers.vendorId, vendorId))
    .orderBy(desc(customers.createdAt))
    .limit(limit)
    .offset((current - 1) * limit);
  const ids = rows.map((r) => r.id);
  const [orderCounts, planCounts] = ids.length
    ? await Promise.all([
        db.select({ customerId: shopOrders.customerId, n: count() }).from(shopOrders).where(inArray(shopOrders.customerId, ids)).groupBy(shopOrders.customerId),
        db
          .select({ customerId: subscriptions.customerId, n: count() })
          .from(subscriptions)
          .where(and(inArray(subscriptions.customerId, ids), or(isNull(subscriptions.endsOn), gte(subscriptions.endsOn, today))))
          .groupBy(subscriptions.customerId),
      ])
    : [[], []];
  const o = new Map(orderCounts.map((r) => [r.customerId, r.n]));
  const p = new Map(planCounts.map((r) => [r.customerId, r.n]));
  return { rows: rows.map((r) => ({ ...r, orders: o.get(r.id) ?? 0, plans: p.get(r.id) ?? 0 })), total, totalPages, page: current, limit };
}

/** Billing tab (read-only): payout history, monthly bills by period and online payments. Payouts are processed at /admin/payouts. */
export async function getAdminVendorBilling(vendorId: string) {
  await requireAdmin();
  const db = getDb();
  const since = since30d();
  const [payouts, periods, [online30], [onlineAll]] = await Promise.all([
    db.select().from(vendorPayouts).where(eq(vendorPayouts.vendorId, vendorId)).orderBy(desc(vendorPayouts.requestedAt)).limit(10),
    db
      .select({ period: invoices.period, n: count(), charges: sum(invoices.chargesPaise), paid: sum(invoices.paymentsPaise), closing: sum(invoices.closingPaise) })
      .from(invoices)
      .where(eq(invoices.vendorId, vendorId))
      .groupBy(invoices.period)
      .orderBy(desc(invoices.period))
      .limit(6),
    db.select({ n: count(), total: sum(payments.amountPaise) }).from(payments).where(and(eq(payments.vendorId, vendorId), eq(payments.status, "paid"), gte(payments.paidAt, since))),
    db.select({ n: count(), total: sum(payments.amountPaise) }).from(payments).where(and(eq(payments.vendorId, vendorId), eq(payments.status, "paid"))),
  ]);
  return {
    payouts,
    periods: periods.map((r) => ({ period: r.period, invoices: r.n, chargesPaise: n(r.charges), paidPaise: n(r.paid), closingPaise: n(r.closing) })),
    online30d: { count: online30?.n ?? 0, paise: n(online30?.total) },
    onlineAll: { count: onlineAll?.n ?? 0, paise: n(onlineAll?.total) },
  };
}

/** Team tab: everyone who can open this store's panel, with their sign-in email where the login service knows it, and unused invites. */
export async function getAdminVendorTeam(vendorId: string) {
  await requireAdmin();
  const db = getDb();
  const [members, invites] = await Promise.all([
    db.select().from(vendorMembers).where(eq(vendorMembers.vendorId, vendorId)).orderBy(vendorMembers.createdAt),
    db.select().from(vendorInvites).where(and(eq(vendorInvites.vendorId, vendorId), isNull(vendorInvites.acceptedAt))).orderBy(desc(vendorInvites.createdAt)),
  ]);
  const people = await Promise.all(
    members.map(async (m) => {
      try {
        const user = await hexclave.getUser(m.userId);
        return { ...m, email: user?.primaryEmail ?? null, displayName: user?.displayName ?? null, missing: !user };
      } catch {
        // The login service is unreachable: show the member anyway.
        return { ...m, email: null, displayName: null, missing: false };
      }
    })
  );
  return { members: people, invites };
}

/** Profile tab: the type-specific profile values, and the kids vetting record when the store is a kids provider. */
export async function getAdminVendorProfile(vendorId: string) {
  await requireAdmin();
  const db = getDb();
  const [vendor] = await db.select({ vendorType: vendors.vendorType, businessType: vendors.businessType }).from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  if (!vendor) return null;
  const type = toVendorType(vendor.vendorType, vendor.businessType);
  const fields = PROFILE_FIELDS[type];
  const [row, kids] = await Promise.all([
    readTypeProfile(db, vendorId, type),
    canUseModule(type, "kids") ? db.select().from(kidsProviderProfiles).where(eq(kidsProviderProfiles.vendorId, vendorId)).limit(1) : Promise.resolve([]),
  ]);
  // Same shaping as the merchant form (vendor-types/queries.ts): only known keys, paise shown as rupees.
  const values: FieldValues = {};
  const raw = row as Record<string, unknown> | null;
  for (const f of fields) {
    const v = raw?.[f.key];
    if (f.kind === "rupees") values[f.key] = typeof v === "number" ? v / 100 : null;
    else if (f.kind === "multi" || f.kind === "tags" || f.kind === "images") values[f.key] = Array.isArray(v) ? (v as string[]) : [];
    else if (f.kind === "bool") values[f.key] = v === true;
    else if (f.kind === "select") values[f.key] = typeof v === "string" ? v : (f.options[0]?.value ?? "");
    else values[f.key] = (v as string | number | null | undefined) ?? null;
  }
  return { type, fields, values, hasRow: row != null, kids: kids[0] ?? null, isKids: canUseModule(type, "kids") };
}
