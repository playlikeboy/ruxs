import "server-only";
import { and, desc, eq, gte, inArray, lt, lte, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { getDb } from "@/db";
import {
  bookings,
  consumers,
  customers,
  invoices,
  kidsChildren,
  kidsServiceBookings,
  kidsServices,
  kidsWorkshopEnrollments,
  kidsWorkshops,
  services,
  shopOrderItems,
  shopOrders,
  supportTickets,
  vendorPayouts,
  vendors,
} from "@/db/schema";
import { addDaysIST } from "@/core/time";
import { istDayStart } from "@/lib/csv-export";
import type { BookingRow, InvoiceRow, ItemLine, Keyed, KidsBookingRow, KidsEnrollmentRow, PayoutRow, ShopOrderRow, TicketRow } from "./columns";

export type Db = ReturnType<typeof getDb>;
export type Fetch<R> = (after: R | null, limit: number) => Promise<R[]>;

// ─── Filters ─────────────────────────────────────────────────────────

/** One of the allowed values, or nothing: a stray value means "no filter", as on the list pages. */
export const oneOf = <T extends string>(allowed: readonly [T, ...T[]]) => z.enum(allowed).optional().catch(undefined);
export const searchText = z.string().trim().max(80).optional().catch(undefined);
/** An IST calendar date, YYYY-MM-DD. */
export const istDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => istDayStart(d) !== null)
  .optional()
  .catch(undefined);
export const dateRangeFilter = { from: istDay, to: istDay };

/** Reads the export's filters from the URL with the list's own schema. Unknown keys (page, …) are dropped. */
export function parseFilters<T extends z.ZodRawShape>(shape: T, sp: URLSearchParams) {
  return z.object(shape).parse(Object.fromEntries(sp.entries()));
}

/** `%needle%` with LIKE wildcards escaped, so a search for "50%" matches literally. */
export function containsPattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
}

/** `from`/`to` are inclusive IST days on a timestamptz column. */
export function betweenIstDays(col: AnyColumn, f: { from?: string; to?: string }): SQL | undefined {
  const from = istDayStart(f.from);
  const until = f.to ? istDayStart(addDaysIST(f.to, 1)) : null;
  return and(from ? gte(col, from) : undefined, until ? lt(col, until) : undefined);
}

/** `from`/`to` are inclusive days on a `date` column. */
export function betweenDates(col: AnyColumn, f: { from?: string; to?: string }): SQL | undefined {
  return and(f.from ? gte(col, f.from) : undefined, f.to ? lte(col, f.to) : undefined);
}

// ─── Keyset paging ───────────────────────────────────────────────────

/**
 * The sort column as text, kept on each row as its cursor. A JS Date drops
 * Postgres's microseconds, so comparing with it would skip or repeat rows that
 * share a millisecond; the text round-trips exactly.
 */
export const cursorText = (col: AnyColumn) => sql<string>`${col}::text`;

/** Rows after `after` when sorted by (col desc, id desc). */
export function olderThan(col: AnyColumn, id: AnyColumn, after: Keyed | null, cast: "timestamptz" | "date" = "timestamptz"): SQL | undefined {
  return after ? sql`(${col}, ${id}) < (${after.ck}::${sql.raw(cast)}, ${after.id})` : undefined;
}

// ─── Lists shared by /admin (every store) and the merchant panel (one store) ───

async function itemsByOrder(db: Db, orderIds: string[]): Promise<Map<string, ItemLine[]>> {
  const out = new Map<string, ItemLine[]>();
  if (orderIds.length === 0) return out;
  const rows = await db
    .select({ orderId: shopOrderItems.orderId, name: shopOrderItems.name, qty: shopOrderItems.qty })
    .from(shopOrderItems)
    .where(inArray(shopOrderItems.orderId, orderIds))
    .orderBy(shopOrderItems.name);
  for (const r of rows) {
    const list = out.get(r.orderId);
    if (list) list.push(r);
    else out.set(r.orderId, [r]);
  }
  return out;
}

export function shopOrderFetch(db: Db, where: SQL | undefined): Fetch<ShopOrderRow> {
  return async (after, limit) => {
    const rows = await db
      .select({
        id: shopOrders.id,
        ck: cursorText(shopOrders.createdAt),
        number: shopOrders.number,
        createdAt: shopOrders.createdAt,
        status: shopOrders.status,
        paymentMode: shopOrders.paymentMode,
        paymentStatus: shopOrders.paymentStatus,
        vendorName: vendors.name,
        vendorSlug: vendors.slug,
        customerName: customers.name,
        customerPhone: customers.phone,
        address: shopOrders.address,
        deliverOn: shopOrders.deliverOn,
        slot: shopOrders.slot,
        subtotalPaise: shopOrders.subtotalPaise,
        discountPaise: shopOrders.discountPaise,
        gstPaise: shopOrders.gstPaise,
        deliveryFeePaise: shopOrders.deliveryFeePaise,
        totalPaise: shopOrders.totalPaise,
        notes: shopOrders.notes,
        cancelReason: shopOrders.cancelReason,
        deliveredAt: shopOrders.deliveredAt,
      })
      .from(shopOrders)
      .innerJoin(vendors, eq(shopOrders.vendorId, vendors.id))
      .innerJoin(customers, eq(shopOrders.customerId, customers.id))
      .where(and(where, olderThan(shopOrders.createdAt, shopOrders.id, after)))
      .orderBy(desc(shopOrders.createdAt), desc(shopOrders.id))
      .limit(limit);
    const items = await itemsByOrder(
      db,
      rows.map((r) => r.id)
    );
    return rows.map((r) => ({ ...r, items: items.get(r.id) ?? [] }));
  };
}

export function bookingFetch(db: Db, where: SQL | undefined): Fetch<BookingRow> {
  return (after, limit) =>
    db
      .select({
        id: bookings.id,
        ck: cursorText(bookings.startsAt),
        number: bookings.number,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        status: bookings.status,
        vendorName: vendors.name,
        vendorSlug: vendors.slug,
        customerName: customers.name,
        customerPhone: customers.phone,
        serviceName: services.name,
        mode: bookings.mode,
        address: bookings.address,
        pricePaise: bookings.pricePaise,
        paymentMode: bookings.paymentMode,
        paymentStatus: bookings.paymentStatus,
        notes: bookings.notes,
        cancelReason: bookings.cancelReason,
        createdAt: bookings.createdAt,
      })
      .from(bookings)
      .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .leftJoin(services, eq(bookings.serviceId, services.id))
      .where(and(where, olderThan(bookings.startsAt, bookings.id, after)))
      .orderBy(desc(bookings.startsAt), desc(bookings.id))
      .limit(limit);
}

export function invoiceFetch(db: Db, where: SQL | undefined): Fetch<InvoiceRow> {
  return (after, limit) =>
    db
      .select({
        id: invoices.id,
        ck: cursorText(invoices.createdAt),
        number: invoices.number,
        period: invoices.period,
        status: invoices.status,
        vendorName: vendors.name,
        vendorSlug: vendors.slug,
        customerName: customers.name,
        customerPhone: customers.phone,
        flat: customers.flat,
        tower: customers.tower,
        society: customers.society,
        openingPaise: invoices.openingPaise,
        chargesPaise: invoices.chargesPaise,
        paymentsPaise: invoices.paymentsPaise,
        closingPaise: invoices.closingPaise,
        paidAt: invoices.paidAt,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .innerJoin(vendors, eq(invoices.vendorId, vendors.id))
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .where(and(where, olderThan(invoices.createdAt, invoices.id, after)))
      .orderBy(desc(invoices.createdAt), desc(invoices.id))
      .limit(limit);
}

export function ticketFetch(db: Db, where: SQL | undefined): Fetch<TicketRow> {
  return (after, limit) =>
    db
      .select({
        id: supportTickets.id,
        ck: cursorText(supportTickets.createdAt),
        number: supportTickets.number,
        createdAt: supportTickets.createdAt,
        status: supportTickets.status,
        priority: supportTickets.priority,
        category: supportTickets.category,
        subject: supportTickets.subject,
        description: supportTickets.description,
        userName: supportTickets.userName,
        userPhone: supportTickets.userPhone,
        userEmail: supportTickets.userEmail,
        vendorName: supportTickets.vendorName,
        adminNotes: supportTickets.adminNotes,
        resolution: supportTickets.resolution,
        resolvedAt: supportTickets.resolvedAt,
      })
      .from(supportTickets)
      .where(and(where, olderThan(supportTickets.createdAt, supportTickets.id, after)))
      .orderBy(desc(supportTickets.createdAt), desc(supportTickets.id))
      .limit(limit);
}

export function payoutFetch(db: Db, where: SQL | undefined): Fetch<PayoutRow> {
  return (after, limit) =>
    db
      .select({
        id: vendorPayouts.id,
        ck: cursorText(vendorPayouts.requestedAt),
        requestedAt: vendorPayouts.requestedAt,
        status: vendorPayouts.status,
        vendorName: vendors.name,
        upiVpa: vendors.upiVpa,
        amountPaise: vendorPayouts.amountPaise,
        period: vendorPayouts.period,
        reference: vendorPayouts.reference,
        note: vendorPayouts.note,
        processedAt: vendorPayouts.processedAt,
      })
      .from(vendorPayouts)
      .innerJoin(vendors, eq(vendorPayouts.vendorId, vendors.id))
      .where(and(where, olderThan(vendorPayouts.requestedAt, vendorPayouts.id, after)))
      .orderBy(desc(vendorPayouts.requestedAt), desc(vendorPayouts.id))
      .limit(limit);
}

export function kidsBookingFetch(db: Db, where: SQL | undefined): Fetch<KidsBookingRow> {
  return (after, limit) =>
    db
      .select({
        id: kidsServiceBookings.id,
        ck: cursorText(kidsServiceBookings.startsAt),
        number: kidsServiceBookings.number,
        startsAt: kidsServiceBookings.startsAt,
        endsAt: kidsServiceBookings.endsAt,
        bookingStatus: kidsServiceBookings.bookingStatus,
        paymentStatus: kidsServiceBookings.paymentStatus,
        vendorName: vendors.name,
        serviceTitle: kidsServices.title,
        childName: kidsChildren.displayName,
        childClass: kidsChildren.schoolClass,
        guardianName: consumers.name,
        guardianPhone: consumers.phone,
        deliveryMode: kidsServiceBookings.deliveryMode,
        pricePaise: kidsServiceBookings.priceSnapshotPaise,
        materialFeePaise: kidsServiceBookings.materialFeeSnapshotPaise,
        cancellationReason: kidsServiceBookings.cancellationReason,
        createdAt: kidsServiceBookings.createdAt,
      })
      .from(kidsServiceBookings)
      .innerJoin(vendors, eq(kidsServiceBookings.vendorId, vendors.id))
      .innerJoin(kidsChildren, eq(kidsServiceBookings.childId, kidsChildren.id))
      .leftJoin(kidsServices, eq(kidsServiceBookings.serviceId, kidsServices.id))
      .leftJoin(consumers, eq(consumers.userId, kidsServiceBookings.guardianUserId))
      .where(and(where, olderThan(kidsServiceBookings.startsAt, kidsServiceBookings.id, after)))
      .orderBy(desc(kidsServiceBookings.startsAt), desc(kidsServiceBookings.id))
      .limit(limit);
}

export function kidsEnrollmentFetch(db: Db, where: SQL | undefined): Fetch<KidsEnrollmentRow> {
  return (after, limit) =>
    db
      .select({
        id: kidsWorkshopEnrollments.id,
        ck: cursorText(kidsWorkshopEnrollments.createdAt),
        createdAt: kidsWorkshopEnrollments.createdAt,
        workshopTitle: kidsWorkshops.title,
        vendorName: vendors.name,
        childName: kidsChildren.displayName,
        childClass: kidsChildren.schoolClass,
        guardianName: consumers.name,
        guardianPhone: consumers.phone,
        status: kidsWorkshopEnrollments.status,
        paymentStatus: kidsWorkshopEnrollments.paymentStatus,
        pricePaise: kidsWorkshopEnrollments.priceSnapshotPaise,
        cancellationReason: kidsWorkshopEnrollments.cancellationReason,
      })
      .from(kidsWorkshopEnrollments)
      .innerJoin(kidsWorkshops, eq(kidsWorkshopEnrollments.workshopId, kidsWorkshops.id))
      .innerJoin(vendors, eq(kidsWorkshops.vendorId, vendors.id))
      .innerJoin(kidsChildren, eq(kidsWorkshopEnrollments.childId, kidsChildren.id))
      .leftJoin(consumers, eq(consumers.userId, kidsWorkshopEnrollments.guardianUserId))
      .where(and(where, olderThan(kidsWorkshopEnrollments.createdAt, kidsWorkshopEnrollments.id, after)))
      .orderBy(desc(kidsWorkshopEnrollments.createdAt), desc(kidsWorkshopEnrollments.id))
      .limit(limit);
}
