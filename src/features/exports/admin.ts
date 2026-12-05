import "server-only";
import { and, count, desc, eq, exists, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  bookings,
  categories,
  consumers,
  customers,
  invoices,
  kidsServiceBookings as kidsBookingsTable,
  kidsWorkshopEnrollments as kidsEnrollmentsTable,
  payments,
  products,
  services,
  shopOrders,
  supportTickets,
  vendorApplications,
  vendorPayouts as payoutsTable,
  vendors,
} from "@/db/schema";
import { STUCK_PLACED_MINUTES } from "@/core/admin-lists";
import { TICKET_CATEGORIES } from "@/core/tickets";
import { todayIST } from "@/core/time";
import { requireAdmin } from "@/lib/auth/session";
import { csvExportResponse, oneShot } from "@/lib/csv-export";
import { getAdminPayouts } from "@/features/payouts/queries";
import { ADMIN_COLUMNS, type AdminExportResource, type ApplicationRow, type HouseholdRow, type PayoutBalanceRow, type VendorRow } from "./columns";
import {
  betweenIstDays,
  bookingFetch,
  containsPattern,
  cursorText,
  dateRangeFilter,
  invoiceFetch,
  kidsBookingFetch,
  kidsEnrollmentFetch,
  olderThan,
  oneOf,
  parseFilters,
  payoutFetch,
  searchText,
  shopOrderFetch,
  ticketFetch,
  type Db,
} from "./shared";

/**
 * Full-list CSV exports for /admin. Each one reads the same filters as its
 * list page (status, q, …), plus optional `from`/`to` IST days.
 */

/** A billing month, YYYY-MM. */
const yearMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .optional()
  .catch(undefined);
const ticketCategory = oneOf(Object.keys(TICKET_CATEGORIES) as [string, ...string[]]);

function countMap<K extends string>(rows: { key: K | null; n: number }[]): Map<string, number> {
  return new Map(rows.filter((r) => r.key != null).map((r) => [r.key as string, r.n]));
}

const BUILDERS: Record<AdminExportResource, (db: Db, sp: URLSearchParams) => Response | Promise<Response>> = {
  orders(db, sp) {
    const f = parseFilters(
      {
        status: oneOf(["awaiting_payment", "placed", "accepted", "out_for_delivery", "delivered", "cancelled", "rejected"]),
        payment: oneOf(["cod", "monthly_bill", "online", "refund_due", "failed"]),
        vendorId: searchText,
        vendor: searchText,
        stuck: oneOf(["1", "true"]),
        q: searchText,
        ...dateRangeFilter,
      },
      sp
    );
    const term = f.q ? containsPattern(f.q) : null;
    const vendorId = f.vendorId ?? f.vendor;
    const now = new Date();
    const payment =
      f.payment === "refund_due"
        ? eq(shopOrders.paymentStatus, "refund_due")
        : f.payment === "failed"
          ? exists(
              db
                .select({ one: sql`1` })
                .from(payments)
                .where(and(eq(payments.shopOrderId, shopOrders.id), eq(payments.status, "failed")))
            )
          : f.payment
            ? eq(shopOrders.paymentMode, f.payment)
            : undefined;
    const where = and(
      f.status ? eq(shopOrders.status, f.status) : undefined,
      vendorId ? eq(shopOrders.vendorId, vendorId) : undefined,
      payment,
      // "Stuck" as the admin queue defines it (core/admin-lists isStuckOrder).
      f.stuck
        ? or(
            and(eq(shopOrders.status, "placed"), lt(shopOrders.createdAt, new Date(now.getTime() - STUCK_PLACED_MINUTES * 60_000))),
            and(inArray(shopOrders.status, ["placed", "accepted", "out_for_delivery"]), lt(shopOrders.deliverOn, todayIST(now)))
          )
        : undefined,
      term
        ? or(ilike(shopOrders.number, term), ilike(vendors.name, term), ilike(customers.name, term), ilike(customers.phone, term), ilike(shopOrders.address, term))
        : undefined,
      betweenIstDays(shopOrders.createdAt, f)
    );
    return csvExportResponse({ resource: "ruxs-orders", ...ADMIN_COLUMNS.orders, fetch: shopOrderFetch(db, where) });
  },

  bookings(db, sp) {
    const f = parseFilters(
      { status: oneOf(["confirmed", "held", "done", "no_show", "cancelled", "refund_due"]), vendorId: searchText, vendor: searchText, q: searchText, ...dateRangeFilter },
      sp
    );
    const term = f.q ? containsPattern(f.q) : null;
    const vendorId = f.vendorId ?? f.vendor;
    const where = and(
      f.status === "refund_due" ? eq(bookings.paymentStatus, "refund_due") : f.status ? eq(bookings.status, f.status) : undefined,
      vendorId ? eq(bookings.vendorId, vendorId) : undefined,
      term
        ? or(ilike(bookings.number, term), ilike(vendors.name, term), ilike(customers.name, term), ilike(customers.phone, term), ilike(services.name, term))
        : undefined,
      betweenIstDays(bookings.startsAt, f)
    );
    return csvExportResponse({ resource: "ruxs-bookings", ...ADMIN_COLUMNS.bookings, fetch: bookingFetch(db, where) });
  },

  households(db, sp) {
    const f = parseFilters({ q: searchText, area: searchText, ...dateRangeFilter }, sp);
    const term = f.q ? containsPattern(f.q) : null;
    const where = and(
      f.area ? eq(consumers.area, f.area) : undefined,
      term
        ? or(
            ilike(consumers.name, term),
            ilike(consumers.phone, term),
            ilike(consumers.email, term),
            ilike(consumers.flat, term),
            ilike(consumers.society, term),
            ilike(consumers.area, term),
            ilike(consumers.city, term)
          )
        : undefined,
      betweenIstDays(consumers.createdAt, f)
    );
    return csvExportResponse<HouseholdRow>({
      resource: "ruxs-households",
      ...ADMIN_COLUMNS.households,
      async fetch(after, limit) {
        const people = await db
          .select({
            id: consumers.userId,
            ck: cursorText(consumers.createdAt),
            name: consumers.name,
            phone: consumers.phone,
            email: consumers.email,
            flat: consumers.flat,
            tower: consumers.tower,
            floor: consumers.floor,
            society: consumers.society,
            landmark: consumers.landmark,
            area: consumers.area,
            city: consumers.city,
            createdAt: consumers.createdAt,
          })
          .from(consumers)
          .where(and(where, olderThan(consumers.createdAt, consumers.userId, after)))
          .orderBy(desc(consumers.createdAt), desc(consumers.userId))
          .limit(limit);
        const ids = people.map((p) => p.id);
        if (ids.length === 0) return [];
        // Counts only for the batch in hand, as the list page does for its page.
        const [orderCounts, storeCounts] = await Promise.all([
          db.select({ key: shopOrders.userId, n: count() }).from(shopOrders).where(inArray(shopOrders.userId, ids)).groupBy(shopOrders.userId),
          db.select({ key: customers.userId, n: count() }).from(customers).where(inArray(customers.userId, ids)).groupBy(customers.userId),
        ]);
        const orders = countMap(orderCounts);
        const stores = countMap(storeCounts);
        return people.map((p) => ({ ...p, orders: orders.get(p.id) ?? 0, stores: stores.get(p.id) ?? 0 }));
      },
    });
  },

  vendors(db, sp) {
    const f = parseFilters({ status: oneOf(["active", "pending", "suspended"]), categoryId: searchText, type: searchText, area: searchText, q: searchText }, sp);
    const term = f.q ? containsPattern(f.q) : null;
    const where = and(
      f.status ? eq(vendors.status, f.status) : undefined,
      f.categoryId ? eq(vendors.categoryId, f.categoryId) : undefined,
      f.type ? eq(vendors.vendorType, f.type) : undefined,
      f.area ? eq(vendors.area, f.area) : undefined,
      term
        ? or(ilike(vendors.name, term), ilike(vendors.slug, term), ilike(vendors.city, term), ilike(vendors.area, term), ilike(vendors.phone, term), ilike(vendors.loginId, term))
        : undefined
    );
    return csvExportResponse<VendorRow>({
      resource: "ruxs-stores",
      ...ADMIN_COLUMNS.vendors,
      async fetch(after, limit) {
        const rows = await db
          .select({
            id: vendors.id,
            ck: cursorText(vendors.createdAt),
            name: vendors.name,
            slug: vendors.slug,
            vendorType: vendors.vendorType,
            categoryId: vendors.categoryId,
            status: vendors.status,
            plan: vendors.plan,
            phone: vendors.phone,
            loginId: vendors.loginId,
            upiVpa: vendors.upiVpa,
            city: vendors.city,
            area: vendors.area,
            acceptingOrders: vendors.acceptingOrders,
            commissionBps: vendors.commissionBps,
            gstBps: vendors.gstBps,
            discountBps: vendors.discountBps,
            deliveryFeePaise: vendors.deliveryFeePaise,
            minOrderPaise: vendors.minOrderPaise,
            createdAt: vendors.createdAt,
          })
          .from(vendors)
          .where(and(where, olderThan(vendors.createdAt, vendors.id, after)))
          .orderBy(desc(vendors.createdAt), desc(vendors.id))
          .limit(limit);
        const ids = rows.map((v) => v.id);
        if (ids.length === 0) return [];
        const [productCounts, customerCounts] = await Promise.all([
          db
            .select({ key: products.vendorId, n: count() })
            .from(products)
            .where(and(inArray(products.vendorId, ids), isNull(products.archivedAt)))
            .groupBy(products.vendorId),
          db.select({ key: customers.vendorId, n: count() }).from(customers).where(inArray(customers.vendorId, ids)).groupBy(customers.vendorId),
        ]);
        const p = countMap(productCounts);
        const c = countMap(customerCounts);
        return rows.map((v) => ({ ...v, products: p.get(v.id) ?? 0, customers: c.get(v.id) ?? 0 }));
      },
    });
  },

  invoices(db, sp) {
    const f = parseFilters(
      {
        period: yearMonth,
        status: oneOf(["generated", "sent", "paid", "partially_paid"]),
        q: searchText,
      },
      sp
    );
    const term = f.q ? containsPattern(f.q) : null;
    const where = and(
      f.period ? eq(invoices.period, f.period) : undefined,
      f.status ? eq(invoices.status, f.status) : undefined,
      term ? or(ilike(invoices.number, term), ilike(customers.name, term), ilike(customers.phone, term), ilike(vendors.name, term)) : undefined
    );
    return csvExportResponse({ resource: "ruxs-invoices", ...ADMIN_COLUMNS.invoices, fetch: invoiceFetch(db, where) });
  },

  tickets(db, sp) {
    const f = parseFilters(
      {
        status: oneOf(["open", "in_progress", "resolved", "closed", "active"]),
        priority: oneOf(["low", "medium", "high", "urgent"]),
        category: ticketCategory,
        // The tickets page calls this filter "owner": a platform admin's id, or "none".
        owner: searchText,
        assigneeId: searchText,
        q: searchText,
        ...dateRangeFilter,
      },
      sp
    );
    const term = f.q ? containsPattern(f.q) : null;
    const assignee = f.owner ?? f.assigneeId;
    // Who owns a ticket: the latest "ticket.assign" row in the activity log (as the tickets list reads it).
    const assigneeId = sql<
      string | null
    >`(select a.data->>'assigneeId' from store_audit_log a where a.entity = 'ticket' and a.entity_id = ${supportTickets.id} and a.action = 'ticket.assign' order by a.created_at desc limit 1)`;
    const where = and(
      f.status === "active" ? inArray(supportTickets.status, ["open", "in_progress"]) : f.status ? eq(supportTickets.status, f.status) : undefined,
      f.priority ? eq(supportTickets.priority, f.priority) : undefined,
      f.category ? eq(supportTickets.category, f.category) : undefined,
      assignee === "none" ? sql`${assigneeId} is null` : assignee ? sql`${assigneeId} = ${assignee}` : undefined,
      term
        ? or(
            ilike(supportTickets.number, term),
            ilike(supportTickets.subject, term),
            ilike(supportTickets.userName, term),
            ilike(supportTickets.userPhone, term),
            ilike(supportTickets.vendorName, term)
          )
        : undefined,
      betweenIstDays(supportTickets.createdAt, f)
    );
    return csvExportResponse({ resource: "ruxs-tickets", ...ADMIN_COLUMNS.tickets, fetch: ticketFetch(db, where) });
  },

  applications(db, sp) {
    // As the page: it opens on "new", ?status=all lists everything, and a search looks in every status unless a tab is chosen.
    const raw = sp.get("status");
    const f = parseFilters({ status: oneOf(["new", "contacted", "approved", "rejected"]), q: searchText, category: searchText, ...dateRangeFilter }, sp);
    const status = raw === "all" ? undefined : (f.status ?? (f.q ? undefined : "new"));
    const term = f.q ? containsPattern(f.q) : null;
    // People search phones the way they say them: "98765 43210" must find +919876543210.
    const digits = f.q?.replace(/\D/g, "") ?? "";
    const where = and(
      status ? eq(vendorApplications.status, status) : undefined,
      f.category ? eq(vendorApplications.categoryId, f.category) : undefined,
      term
        ? or(
            ilike(vendorApplications.businessName, term),
            ilike(vendorApplications.ownerName, term),
            ilike(vendorApplications.phone, term),
            digits.length >= 4 ? ilike(vendorApplications.phone, `%${digits.slice(-10)}%`) : undefined,
            ilike(vendorApplications.email, term),
            ilike(vendorApplications.area, term),
            ilike(vendorApplications.city, term)
          )
        : undefined,
      betweenIstDays(vendorApplications.createdAt, f)
    );
    return csvExportResponse<ApplicationRow>({
      resource: "ruxs-applications",
      ...ADMIN_COLUMNS.applications,
      fetch: (after, limit) =>
        db
          .select({
            id: vendorApplications.id,
            ck: cursorText(vendorApplications.createdAt),
            createdAt: vendorApplications.createdAt,
            status: vendorApplications.status,
            businessName: vendorApplications.businessName,
            ownerName: vendorApplications.ownerName,
            phone: vendorApplications.phone,
            email: vendorApplications.email,
            categoryLabel: categories.label,
            categoryId: vendorApplications.categoryId,
            area: vendorApplications.area,
            city: vendorApplications.city,
            details: vendorApplications.details,
            adminNotes: vendorApplications.adminNotes,
            vendorId: vendorApplications.vendorId,
          })
          .from(vendorApplications)
          .leftJoin(categories, eq(vendorApplications.categoryId, categories.id))
          .where(and(where, olderThan(vendorApplications.createdAt, vendorApplications.id, after)))
          .orderBy(desc(vendorApplications.createdAt), desc(vendorApplications.id))
          .limit(limit),
    });
  },

  "payout-requests"(db, sp) {
    const f = parseFilters({ status: oneOf(["requested", "paid", "rejected"]), ...dateRangeFilter }, sp);
    const where = and(f.status ? eq(payoutsTable.status, f.status) : undefined, betweenIstDays(payoutsTable.requestedAt, f));
    return csvExportResponse({ resource: "ruxs-withdrawal-requests", ...ADMIN_COLUMNS["payout-requests"], fetch: payoutFetch(db, where) });
  },

  async "payout-balances"() {
    // One row per store, worked out by the same balance maths the Payouts page shows.
    // Loaded before the response starts: getAdminPayouts() checks the session, and
    // the session cannot be read once the body is streaming.
    const { balances } = await getAdminPayouts();
    const rows: PayoutBalanceRow[] = balances.map(({ vendor, balance }) => ({
      id: vendor.id,
      ck: "",
      vendorName: vendor.name,
      vendorSlug: vendor.slug,
      upiVpa: vendor.upiVpa,
      availablePaise: balance.availablePaise,
      pendingPaise: balance.pendingPaise,
      requestedPaise: balance.requestedPaise,
      withdrawnPaise: balance.withdrawnPaise,
      feePaise: balance.feePaise,
    }));
    return csvExportResponse({ resource: "ruxs-payout-balances", ...ADMIN_COLUMNS["payout-balances"], fetch: oneShot(async () => rows) });
  },

  "kids-bookings"(db, sp) {
    const f = parseFilters({ status: oneOf(["held", "confirmed", "completed", "cancelled"]), ...dateRangeFilter }, sp);
    const where = and(f.status ? eq(kidsBookingsTable.bookingStatus, f.status) : undefined, betweenIstDays(kidsBookingsTable.startsAt, f));
    return csvExportResponse({ resource: "ruxs-kids-bookings", ...ADMIN_COLUMNS["kids-bookings"], fetch: kidsBookingFetch(db, where) });
  },

  "kids-enrollments"(db, sp) {
    const f = parseFilters({ status: oneOf(["pending", "confirmed", "cancelled", "waitlisted"]), ...dateRangeFilter }, sp);
    const where = and(f.status ? eq(kidsEnrollmentsTable.status, f.status) : undefined, betweenIstDays(kidsEnrollmentsTable.createdAt, f));
    return csvExportResponse({ resource: "ruxs-kids-enrollments", ...ADMIN_COLUMNS["kids-enrollments"], fetch: kidsEnrollmentFetch(db, where) });
  },
};

/** Platform admins only. The route calls requireAdmin() first; it is repeated here so this can never be reached unguarded. */
export async function adminExportResponse(resource: AdminExportResource, sp: URLSearchParams): Promise<Response> {
  await requireAdmin();
  return BUILDERS[resource](getDb(), sp);
}
