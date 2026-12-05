import "server-only";
import { and, desc, eq, gte, ilike, inArray, lt, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  bookings,
  customers,
  invoices,
  kidsServiceBookings,
  kidsWorkshopEnrollments,
  kidsWorkshops,
  ledgerEntries,
  orders,
  payments,
  products,
  shopOrders,
  subscriptions,
  supportTickets,
  vendorPayouts,
  vendorReviews,
} from "@/db/schema";
import { TICKET_CATEGORIES } from "@/core/tickets";
import type { Module } from "@/core/vendor-types";
import { requireVendorModule, type Role } from "@/lib/auth/session";
import { csvExportResponse } from "@/lib/csv-export";
import {
  MERCHANT_COLUMNS,
  type DeliveryRow,
  type LedgerRow,
  type MerchantCustomerRow,
  type MerchantExportResource,
  type PaymentRow,
  type SubscriptionRow,
  type VendorReviewRow,
} from "./columns";
import {
  betweenDates,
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
 * Full-list CSV exports for one store's merchant panel. Every query is pinned
 * to the vendorId that requireVendorModule() returned, so a file can only ever
 * hold that store's own customers and money.
 */

const OWNER: Role[] = ["owner"];
const TEAM: Role[] = ["owner", "staff"];

/**
 * Who may download what. Each export needs the tool (module) its list lives
 * under, and money files (bills, khata, payments, payouts) are for the owner
 * only. Drivers export nothing.
 */
export const MERCHANT_EXPORT_ACCESS: Record<MerchantExportResource, { module: Module; roles: Role[] }> = {
  orders: { module: "orders", roles: TEAM },
  deliveries: { module: "subscriptions", roles: TEAM },
  customers: { module: "customers", roles: TEAM },
  subscriptions: { module: "subscriptions", roles: TEAM },
  bills: { module: "bills", roles: OWNER },
  ledger: { module: "bills", roles: OWNER },
  bookings: { module: "bookings", roles: TEAM },
  payments: { module: "earnings", roles: OWNER },
  payouts: { module: "earnings", roles: OWNER },
  tickets: { module: "disputes", roles: TEAM },
  reviews: { module: "reviews", roles: TEAM },
  "kids-bookings": { module: "kids", roles: TEAM },
  "kids-enrollments": { module: "kids", roles: TEAM },
};

/** Reports are reviewed by RUXs only, so the reported store never learns who reported it. */
const REPORT_CATEGORIES = Object.entries(TICKET_CATEGORIES)
  .filter(([, meta]) => meta.isReport)
  .map(([id]) => id);

const yearMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .optional()
  .catch(undefined);

const BUILDERS: Record<MerchantExportResource, (db: Db, vendorId: string, slug: string, sp: URLSearchParams) => Response> = {
  orders(db, vendorId, slug, sp) {
    const f = parseFilters({ view: oneOf(["open", "done"]), ...dateRangeFilter }, sp);
    const view: SQL | undefined =
      f.view === "open"
        ? inArray(shopOrders.status, ["placed", "accepted", "out_for_delivery"])
        : f.view === "done"
          ? inArray(shopOrders.status, ["delivered", "cancelled", "rejected"])
          : ne(shopOrders.status, "awaiting_payment");
    const where = and(
      eq(shopOrders.vendorId, vendorId),
      view,
      // Online orders abandoned before payment never reached the store.
      or(ne(shopOrders.paymentMode, "online"), ne(shopOrders.paymentStatus, "unpaid")),
      betweenIstDays(shopOrders.createdAt, f)
    );
    return csvExportResponse({ resource: `${slug}-orders`, ...MERCHANT_COLUMNS.orders, fetch: shopOrderFetch(db, where) });
  },

  deliveries(db, vendorId, slug, sp) {
    const f = parseFilters({ status: oneOf(["confirmed", "skipped", "late_skip", "delivered", "failed"]), ...dateRangeFilter }, sp);
    const where = and(eq(orders.vendorId, vendorId), f.status ? eq(orders.status, f.status) : undefined, betweenDates(orders.serviceDate, f));
    return csvExportResponse<DeliveryRow>({
      resource: `${slug}-deliveries`,
      ...MERCHANT_COLUMNS.deliveries,
      fetch: (after, limit) =>
        db
          .select({
            id: orders.id,
            ck: cursorText(orders.serviceDate),
            serviceDate: orders.serviceDate,
            shift: orders.shift,
            status: orders.status,
            customerName: customers.name,
            flat: customers.flat,
            tower: customers.tower,
            society: customers.society,
            productName: products.name,
            qty: orders.qty,
            unitPricePaise: orders.unitPricePaise,
            deliveredAt: orders.deliveredAt,
            failedReason: orders.failedReason,
          })
          .from(orders)
          .innerJoin(customers, eq(orders.customerId, customers.id))
          .innerJoin(products, eq(orders.productId, products.id))
          .where(and(where, olderThan(orders.serviceDate, orders.id, after, "date")))
          .orderBy(desc(orders.serviceDate), desc(orders.id))
          .limit(limit),
    });
  },

  customers(db, vendorId, slug, sp) {
    const f = parseFilters({ q: searchText }, sp);
    const term = f.q ? containsPattern(f.q) : null;
    const where = and(
      eq(customers.vendorId, vendorId),
      term ? or(ilike(customers.name, term), ilike(customers.phone, term), ilike(customers.society, term), ilike(customers.flat, term)) : undefined
    );
    return csvExportResponse<MerchantCustomerRow>({
      resource: `${slug}-customers`,
      ...MERCHANT_COLUMNS.customers,
      async fetch(after, limit) {
        const rows = await db
          .select({
            id: customers.id,
            ck: cursorText(customers.createdAt),
            name: customers.name,
            phone: customers.phone,
            flat: customers.flat,
            tower: customers.tower,
            floor: customers.floor,
            society: customers.society,
            userId: customers.userId,
            createdAt: customers.createdAt,
          })
          .from(customers)
          .where(and(where, olderThan(customers.createdAt, customers.id, after)))
          .orderBy(desc(customers.createdAt), desc(customers.id))
          .limit(limit);
        if (rows.length === 0) return [];
        // Balance = the ledger's sum, for the batch in hand only.
        const sums = await db
          .select({ customerId: ledgerEntries.customerId, paise: sql<number>`coalesce(sum(${ledgerEntries.amountPaise}), 0)`.mapWith(Number) })
          .from(ledgerEntries)
          .where(
            and(
              eq(ledgerEntries.vendorId, vendorId),
              inArray(
                ledgerEntries.customerId,
                rows.map((r) => r.id)
              )
            )
          )
          .groupBy(ledgerEntries.customerId);
        const balance = new Map(sums.map((s) => [s.customerId, s.paise]));
        return rows.map((r) => ({ ...r, balancePaise: balance.get(r.id) ?? 0 }));
      },
    });
  },

  subscriptions(db, vendorId, slug) {
    return csvExportResponse<SubscriptionRow>({
      resource: `${slug}-plans`,
      ...MERCHANT_COLUMNS.subscriptions,
      fetch: (after, limit) =>
        db
          .select({
            id: subscriptions.id,
            ck: cursorText(subscriptions.createdAt),
            customerName: customers.name,
            flat: customers.flat,
            tower: customers.tower,
            society: customers.society,
            productName: products.name,
            shift: products.shift,
            qty: subscriptions.qty,
            pricePaise: products.pricePaise,
            days: subscriptions.days,
            startsOn: subscriptions.startsOn,
            endsOn: subscriptions.endsOn,
            createdAt: subscriptions.createdAt,
          })
          .from(subscriptions)
          .innerJoin(products, eq(subscriptions.productId, products.id))
          .innerJoin(customers, eq(subscriptions.customerId, customers.id))
          .where(and(eq(subscriptions.vendorId, vendorId), olderThan(subscriptions.createdAt, subscriptions.id, after)))
          .orderBy(desc(subscriptions.createdAt), desc(subscriptions.id))
          .limit(limit),
    });
  },

  bills(db, vendorId, slug, sp) {
    const f = parseFilters({ period: yearMonth }, sp);
    const where = and(eq(invoices.vendorId, vendorId), f.period ? eq(invoices.period, f.period) : undefined);
    return csvExportResponse({ resource: `${slug}-bills${f.period ? `-${f.period}` : ""}`, ...MERCHANT_COLUMNS.bills, fetch: invoiceFetch(db, where) });
  },

  ledger(db, vendorId, slug, sp) {
    const f = parseFilters({ customer: searchText, ...dateRangeFilter }, sp);
    const where = and(
      eq(ledgerEntries.vendorId, vendorId),
      f.customer ? eq(ledgerEntries.customerId, f.customer) : undefined,
      betweenIstDays(ledgerEntries.createdAt, f)
    );
    return csvExportResponse<LedgerRow>({
      resource: `${slug}-khata`,
      ...MERCHANT_COLUMNS.ledger,
      fetch: (after, limit) =>
        db
          .select({
            id: ledgerEntries.id,
            ck: cursorText(ledgerEntries.createdAt),
            createdAt: ledgerEntries.createdAt,
            customerName: customers.name,
            flat: customers.flat,
            tower: customers.tower,
            society: customers.society,
            type: ledgerEntries.type,
            amountPaise: ledgerEntries.amountPaise,
            notes: ledgerEntries.notes,
            invoiceNumber: invoices.number,
          })
          .from(ledgerEntries)
          .innerJoin(customers, eq(ledgerEntries.customerId, customers.id))
          .leftJoin(invoices, eq(ledgerEntries.invoiceId, invoices.id))
          .where(and(where, olderThan(ledgerEntries.createdAt, ledgerEntries.id, after)))
          .orderBy(desc(ledgerEntries.createdAt), desc(ledgerEntries.id))
          .limit(limit),
    });
  },

  bookings(db, vendorId, slug, sp) {
    const f = parseFilters({ tab: oneOf(["upcoming", "past", "cancelled"]), ...dateRangeFilter }, sp);
    const now = new Date();
    // Same three tabs as the bookings list; no tab means every booking.
    const tab: SQL | undefined =
      f.tab === "upcoming"
        ? and(gte(bookings.endsAt, now), inArray(bookings.status, ["held", "confirmed"]))
        : f.tab === "past"
          ? and(lt(bookings.endsAt, now), inArray(bookings.status, ["confirmed", "done", "no_show"]))
          : f.tab === "cancelled"
            ? eq(bookings.status, "cancelled")
            : undefined;
    const where = and(eq(bookings.vendorId, vendorId), tab, betweenIstDays(bookings.startsAt, f));
    return csvExportResponse({ resource: `${slug}-bookings`, ...MERCHANT_COLUMNS.bookings, fetch: bookingFetch(db, where) });
  },

  payments(db, vendorId, slug, sp) {
    const f = parseFilters(dateRangeFilter, sp);
    const where = and(eq(payments.vendorId, vendorId), eq(payments.status, "paid"), betweenIstDays(payments.paidAt, f));
    return csvExportResponse<PaymentRow>({
      resource: `${slug}-online-payments`,
      ...MERCHANT_COLUMNS.payments,
      fetch: (after, limit) =>
        db
          .select({
            id: payments.id,
            ck: cursorText(payments.createdAt),
            paidAt: payments.paidAt,
            customerName: customers.name,
            purpose: payments.purpose,
            orderNumber: shopOrders.number,
            bookingNumber: bookings.number,
            amountPaise: payments.amountPaise,
            razorpayPaymentId: payments.razorpayPaymentId,
          })
          .from(payments)
          .innerJoin(customers, eq(payments.customerId, customers.id))
          .leftJoin(shopOrders, eq(payments.shopOrderId, shopOrders.id))
          .leftJoin(bookings, eq(payments.bookingId, bookings.id))
          .where(and(where, olderThan(payments.createdAt, payments.id, after)))
          .orderBy(desc(payments.createdAt), desc(payments.id))
          .limit(limit),
    });
  },

  payouts(db, vendorId, slug) {
    return csvExportResponse({ resource: `${slug}-payouts`, ...MERCHANT_COLUMNS.payouts, fetch: payoutFetch(db, eq(vendorPayouts.vendorId, vendorId)) });
  },

  tickets(db, vendorId, slug) {
    const where = and(eq(supportTickets.vendorId, vendorId), notInArray(supportTickets.category, REPORT_CATEGORIES));
    return csvExportResponse({ resource: `${slug}-disputes`, ...MERCHANT_COLUMNS.tickets, fetch: ticketFetch(db, where) });
  },

  reviews(db, vendorId, slug) {
    return csvExportResponse<VendorReviewRow>({
      resource: `${slug}-reviews`,
      ...MERCHANT_COLUMNS.reviews,
      fetch: (after, limit) =>
        db
          .select({
            id: vendorReviews.id,
            ck: cursorText(vendorReviews.createdAt),
            updatedAt: vendorReviews.updatedAt,
            rating: vendorReviews.rating,
            authorName: vendorReviews.authorName,
            comment: vendorReviews.comment,
            reply: vendorReviews.reply,
            repliedAt: vendorReviews.repliedAt,
            isHidden: vendorReviews.isHidden,
          })
          .from(vendorReviews)
          .where(and(eq(vendorReviews.vendorId, vendorId), olderThan(vendorReviews.createdAt, vendorReviews.id, after)))
          .orderBy(desc(vendorReviews.createdAt), desc(vendorReviews.id))
          .limit(limit),
    });
  },

  "kids-bookings"(db, vendorId, slug, sp) {
    const f = parseFilters({ status: oneOf(["held", "confirmed", "completed", "cancelled"]), ...dateRangeFilter }, sp);
    const where = and(
      eq(kidsServiceBookings.vendorId, vendorId),
      f.status ? eq(kidsServiceBookings.bookingStatus, f.status) : undefined,
      betweenIstDays(kidsServiceBookings.startsAt, f)
    );
    return csvExportResponse({ resource: `${slug}-class-bookings`, ...MERCHANT_COLUMNS["kids-bookings"], fetch: kidsBookingFetch(db, where) });
  },

  "kids-enrollments"(db, vendorId, slug, sp) {
    const f = parseFilters({ status: oneOf(["pending", "confirmed", "cancelled", "waitlisted"]), ...dateRangeFilter }, sp);
    const where = and(
      eq(kidsWorkshops.vendorId, vendorId),
      f.status ? eq(kidsWorkshopEnrollments.status, f.status) : undefined,
      betweenIstDays(kidsWorkshopEnrollments.createdAt, f)
    );
    return csvExportResponse({ resource: `${slug}-workshop-enrollments`, ...MERCHANT_COLUMNS["kids-enrollments"], fetch: kidsEnrollmentFetch(db, where) });
  },
};

/**
 * `vendorId` comes only from requireVendorModule() (requireVendorAccess plus
 * the vendor-type gate), never from the URL: the slug only names which store
 * the signed-in member is asking for.
 */
export async function merchantExportResponse(slug: string, resource: MerchantExportResource, sp: URLSearchParams): Promise<Response> {
  const { module, roles } = MERCHANT_EXPORT_ACCESS[resource];
  const access = await requireVendorModule(slug, module, roles);
  return BUILDERS[resource](getDb(), access.vendorId, access.vendor.slug, sp);
}
