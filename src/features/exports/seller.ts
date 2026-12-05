import "server-only";
import { and, asc, count, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  consumers,
  storeAuditLog,
  storeFulfilmentPartners,
  storeOrderItems,
  storeOrders,
  storeProductReviews,
  storeProducts,
  storeReturnRequests,
  storeStockMovements,
} from "@/db/schema";
import { csvExportResponse, oneShot, type CsvExport } from "@/lib/csv-export";
import { getAdminStoreCoupons } from "@/features/store/admin-queries";
import { writeStoreAudit } from "@/features/store/audit";
import { istDayRange, parseDay, parsePaymentMode } from "@/core/store-ops";
import { parseOrderFilter, parseProductFilter, parseReviewFilter, parseSearch } from "@/features/store/schemas";
import { parseSellerReturnFilter } from "@/features/store/seller-orders";
import { loadStoreSettings } from "@/features/store/settings";
import { parseStockReason } from "@/features/store/seller-queries";
import { requireSeller } from "@/features/store/seller-auth";
import type { AdminStoreOrderFilter, AdminStoreProductFilter } from "@/features/store/types";
import {
  SELLER_COLUMNS,
  type ItemLine,
  type SellerExportResource,
  type StockMoveRow,
  type StoreAuditRow,
  type StoreCouponRow,
  type StoreCustomerRow,
  type StoreOrderRow,
  type StoreProductRow,
  type StoreReturnRow,
  type StoreReviewRow,
} from "./columns";
import { betweenIstDays, containsPattern, cursorText, dateRangeFilter, olderThan, parseFilters, type Db } from "./shared";

/**
 * Full-list CSV exports for /seller-portal. Filters are read with the same
 * parsers the list pages use (src/features/store/schemas.ts), so the file
 * holds what the operator is looking at, across every page.
 */

const one = (sp: URLSearchParams, key: string) => sp.get(key) ?? undefined;

// Same rules as the products list (features/store/queries.ts).
function productFilterWhere(filter: AdminStoreProductFilter): SQL | undefined {
  const live = isNull(storeProducts.archivedAt);
  switch (filter) {
    case "active":
      return and(live, eq(storeProducts.isActive, true));
    case "inactive":
      return and(live, eq(storeProducts.isActive, false));
    case "archived":
      return isNotNull(storeProducts.archivedAt);
    case "low":
      return and(live, sql`${storeProducts.stock} > 0`, lte(storeProducts.stock, storeProducts.lowStockAt));
    case "out":
      return and(live, eq(storeProducts.stock, 0));
    default:
      return live;
  }
}

// Same rules as the orders list (features/store/queries.ts).
function orderFilterWhere(filter: AdminStoreOrderFilter): SQL | undefined {
  switch (filter) {
    case "all":
      return undefined;
    case "open":
      return inArray(storeOrders.status, ["placed", "packed", "out_for_delivery"]);
    case "refund_due":
      return eq(storeOrders.paymentStatus, "refund_due");
    case "to_forward":
      return and(inArray(storeOrders.status, ["placed", "packed"]), isNull(storeOrders.partnerId));
    default:
      return eq(storeOrders.status, filter);
  }
}

/** Open orders past their dispatch or delivery promise: the SQL the orders list uses for its "late" filter. */
function lateWhere(dispatchDays: number, now: Date): SQL {
  const days = Math.max(1, dispatchDays);
  return sql`(
    (${storeOrders.status} in ('placed','packed') and coalesce(${storeOrders.placedAt}, ${storeOrders.createdAt}) < ${now}::timestamptz - make_interval(days => ${days}))
    or (${storeOrders.status} = 'out_for_delivery' and coalesce(${storeOrders.shippedAt}, ${storeOrders.packedAt}, ${storeOrders.placedAt}, ${storeOrders.createdAt}) < ${now}::timestamptz - make_interval(days => greatest(1, coalesce(${storeOrders.etaMaxDays}, 7))))
  )`;
}

const BOOKED = ["placed", "packed", "out_for_delivery", "delivered"];

type Built<R> = { exp: Omit<CsvExport<R>, "onDone">; filters: Record<string, unknown> };
// Each builder returns its own row type; the registry only needs "some export".
type AnyBuilt = Built<any>;

const BUILDERS: Record<SellerExportResource, (db: Db, sp: URLSearchParams) => AnyBuilt | Promise<AnyBuilt>> = {
  products(db, sp): Built<StoreProductRow> {
    const q = parseSearch(one(sp, "q"));
    const filter = parseProductFilter(one(sp, "filter"));
    const category = parseSearch(one(sp, "category"));
    const term = q ? containsPattern(q) : null;
    const where = and(
      term ? or(ilike(storeProducts.name, term), ilike(storeProducts.sku, term), ilike(storeProducts.brand, term)) : undefined,
      category ? eq(storeProducts.categoryId, category) : undefined,
      productFilterWhere(filter)
    );
    return {
      filters: { q, filter, category },
      exp: {
        resource: "ruxs-store-products",
        ...SELLER_COLUMNS.products,
        // SKU is unique and indexed: the file comes out in SKU order, ready to edit and import again.
        fetch: (after, limit) =>
          db
            .select({
              id: storeProducts.id,
              ck: storeProducts.sku,
              sku: storeProducts.sku,
              name: storeProducts.name,
              categoryId: storeProducts.categoryId,
              pricePaise: storeProducts.pricePaise,
              mrpPaise: storeProducts.mrpPaise,
              stock: storeProducts.stock,
              lowStockAt: storeProducts.lowStockAt,
              gstBps: storeProducts.gstBps,
              ageMin: storeProducts.ageMin,
              ageMax: storeProducts.ageMax,
              brand: storeProducts.brand,
              tagline: storeProducts.tagline,
              description: storeProducts.description,
              skills: storeProducts.skills,
              boxContents: storeProducts.boxContents,
              safetyNotes: storeProducts.safetyNotes,
              weightGrams: storeProducts.weightGrams,
              images: storeProducts.images,
              isFeatured: storeProducts.isFeatured,
              isActive: storeProducts.isActive,
              slug: storeProducts.slug,
            })
            .from(storeProducts)
            .where(and(where, after ? gt(storeProducts.sku, after.sku) : undefined))
            .orderBy(asc(storeProducts.sku))
            .limit(limit),
      },
    };
  },

  async orders(db, sp): Promise<Built<StoreOrderRow>> {
    // The orders list's own filters (features/store/seller-orders.ts): status, q, pay, partner, from, to, late.
    const status = parseOrderFilter(one(sp, "status"));
    const q = parseSearch(one(sp, "q"));
    const pay = parsePaymentMode(one(sp, "pay"));
    const partner = parseSearch(one(sp, "partner"));
    const late = sp.get("late") === "1";
    const { start, end } = istDayRange(parseDay(one(sp, "from")), parseDay(one(sp, "to")));
    const term = q ? containsPattern(q) : null;
    const where = and(
      term
        ? or(
            ilike(storeOrders.orderNumber, term),
            ilike(storeOrders.customerName, term),
            ilike(storeOrders.phone, term),
            ilike(storeOrders.shipPincode, term),
            ilike(storeOrders.trackingNumber, term)
          )
        : undefined,
      pay === "all" ? undefined : eq(storeOrders.paymentMode, pay),
      !partner || partner === "all" ? undefined : partner === "none" ? isNull(storeOrders.partnerId) : eq(storeOrders.partnerId, partner),
      start ? gte(storeOrders.createdAt, start) : undefined,
      end ? lt(storeOrders.createdAt, end) : undefined,
      orderFilterWhere(status),
      late ? lateWhere((await loadStoreSettings(db)).dispatchDays, new Date()) : undefined
    );
    return {
      filters: { status, q, pay: pay === "all" ? undefined : pay, partner, from: one(sp, "from"), to: one(sp, "to"), late: late || undefined },
      exp: {
        resource: "ruxs-store-orders",
        ...SELLER_COLUMNS.orders,
        async fetch(after, limit) {
          const rows = await db
            .select({
              id: storeOrders.id,
              ck: cursorText(storeOrders.createdAt),
              orderNumber: storeOrders.orderNumber,
              placedAt: storeOrders.placedAt,
              createdAt: storeOrders.createdAt,
              status: storeOrders.status,
              paymentMode: storeOrders.paymentMode,
              paymentStatus: storeOrders.paymentStatus,
              customerName: storeOrders.customerName,
              phone: storeOrders.phone,
              address: storeOrders.address,
              shipCity: storeOrders.shipCity,
              shipState: storeOrders.shipState,
              shipPincode: storeOrders.shipPincode,
              subtotalPaise: storeOrders.subtotalPaise,
              deliveryFeePaise: storeOrders.deliveryFeePaise,
              discountPaise: storeOrders.discountPaise,
              couponCode: storeOrders.couponCode,
              totalPaise: storeOrders.totalPaise,
              partnerName: storeFulfilmentPartners.name,
              partnerRef: storeOrders.partnerRef,
              courier: storeOrders.courier,
              trackingNumber: storeOrders.trackingNumber,
              deliveredAt: storeOrders.deliveredAt,
            })
            .from(storeOrders)
            .leftJoin(storeFulfilmentPartners, eq(storeFulfilmentPartners.id, storeOrders.partnerId))
            .where(and(where, olderThan(storeOrders.createdAt, storeOrders.id, after)))
            .orderBy(desc(storeOrders.createdAt), desc(storeOrders.id))
            .limit(limit);
          if (rows.length === 0) return [];
          const lines = await db
            .select({ orderId: storeOrderItems.orderId, name: storeOrderItems.name, qty: storeOrderItems.qty })
            .from(storeOrderItems)
            .where(
              inArray(
                storeOrderItems.orderId,
                rows.map((r) => r.id)
              )
            )
            .orderBy(asc(storeOrderItems.name));
          const items = new Map<string, ItemLine[]>();
          for (const l of lines) {
            const list = items.get(l.orderId);
            if (list) list.push(l);
            else items.set(l.orderId, [l]);
          }
          return rows.map((r) => ({ ...r, items: items.get(r.id) ?? [] }));
        },
      },
    };
  },

  inventory(db, sp): Built<StockMoveRow> {
    const reason = parseStockReason(one(sp, "reason"));
    const q = parseSearch(one(sp, "q"));
    const term = q ? containsPattern(q) : null;
    const range = parseFilters(dateRangeFilter, sp);
    const where = and(
      reason === "all" ? undefined : eq(storeStockMovements.reason, reason),
      term ? or(ilike(storeProducts.name, term), ilike(storeProducts.sku, term)) : undefined,
      betweenIstDays(storeStockMovements.createdAt, range)
    );
    return {
      filters: { reason, q, ...range },
      exp: {
        resource: "ruxs-store-stock-changes",
        ...SELLER_COLUMNS.inventory,
        fetch: (after, limit) =>
          db
            .select({
              id: storeStockMovements.id,
              ck: cursorText(storeStockMovements.createdAt),
              createdAt: storeStockMovements.createdAt,
              sku: storeProducts.sku,
              productName: storeProducts.name,
              reason: storeStockMovements.reason,
              delta: storeStockMovements.delta,
              stockAfter: storeStockMovements.stockAfter,
              orderNumber: storeOrders.orderNumber,
              note: storeStockMovements.note,
            })
            .from(storeStockMovements)
            .innerJoin(storeProducts, eq(storeStockMovements.productId, storeProducts.id))
            .leftJoin(storeOrders, eq(storeStockMovements.orderId, storeOrders.id))
            .where(and(where, olderThan(storeStockMovements.createdAt, storeStockMovements.id, after)))
            .orderBy(desc(storeStockMovements.createdAt), desc(storeStockMovements.id))
            .limit(limit),
      },
    };
  },

  customers(db, sp): Built<StoreCustomerRow> {
    const q = parseSearch(one(sp, "q"));
    const term = q ? containsPattern(q) : null;
    // A search narrows which households match; their totals still count every order they placed.
    const matching = term
      ? inArray(
          storeOrders.userId,
          db
            .select({ id: storeOrders.userId })
            .from(storeOrders)
            .where(or(ilike(storeOrders.customerName, term), ilike(storeOrders.phone, term)))
        )
      : undefined;
    const booked = inArray(storeOrders.status, BOOKED);
    const latest = (col: typeof storeOrders.customerName | typeof storeOrders.phone | typeof storeOrders.shipCity | typeof storeOrders.shipState) =>
      sql<string | null>`(array_agg(${col} order by ${storeOrders.createdAt} desc))[1]`;
    return {
      filters: { q },
      exp: {
        resource: "ruxs-store-customers",
        ...SELLER_COLUMNS.customers,
        // One row per household, walked in user-id order (indexed) so batches never overlap.
        fetch: (after, limit) =>
          db
            .select({
              id: storeOrders.userId,
              ck: storeOrders.userId,
              name: latest(storeOrders.customerName),
              phone: latest(storeOrders.phone),
              city: latest(storeOrders.shipCity),
              state: latest(storeOrders.shipState),
              orders: sql<number>`count(*) filter (where ${booked})`.mapWith(Number),
              spentPaise: sql<number>`coalesce(sum(${storeOrders.totalPaise}) filter (where ${booked}), 0)`.mapWith(Number),
              allOrders: count(),
              lastOrderAt: sql<Date>`max(${storeOrders.createdAt})`.mapWith(storeOrders.createdAt),
            })
            .from(storeOrders)
            .where(and(matching, after ? gt(storeOrders.userId, after.id) : undefined))
            .groupBy(storeOrders.userId)
            .orderBy(asc(storeOrders.userId))
            .limit(limit),
      },
    };
  },

  async coupons(): Promise<Built<StoreCouponRow>> {
    // A short list with worked-out states, read before the response starts:
    // getAdminStoreCoupons() checks the session, which a streaming body cannot read.
    const rows: StoreCouponRow[] = (await getAdminStoreCoupons()).map((c) => ({ ...c, ck: "" }));
    return {
      filters: {},
      exp: { resource: "ruxs-store-coupons", ...SELLER_COLUMNS.coupons, fetch: oneShot(async () => rows) },
    };
  },

  reviews(db, sp): Built<StoreReviewRow> {
    const status = parseReviewFilter(one(sp, "status"));
    // ?rating=low is the list's "1 and 2 stars" filter.
    const low = sp.get("rating") === "low";
    const where = and(status === "all" ? undefined : eq(storeProductReviews.status, status), low ? lte(storeProductReviews.rating, 2) : undefined);
    return {
      filters: { status, rating: low ? "low" : undefined },
      exp: {
        resource: "ruxs-store-reviews",
        ...SELLER_COLUMNS.reviews,
        fetch: (after, limit) =>
          db
            .select({
              id: storeProductReviews.id,
              ck: cursorText(storeProductReviews.createdAt),
              updatedAt: storeProductReviews.updatedAt,
              createdAt: storeProductReviews.createdAt,
              status: storeProductReviews.status,
              rating: storeProductReviews.rating,
              productName: storeProducts.name,
              customerName: consumers.name,
              orderNumber: storeOrders.orderNumber,
              title: storeProductReviews.title,
              body: storeProductReviews.body,
            })
            .from(storeProductReviews)
            .innerJoin(storeProducts, eq(storeProductReviews.productId, storeProducts.id))
            .leftJoin(consumers, eq(consumers.userId, storeProductReviews.userId))
            .leftJoin(storeOrders, eq(storeOrders.id, storeProductReviews.orderId))
            .where(and(where, olderThan(storeProductReviews.createdAt, storeProductReviews.id, after)))
            .orderBy(desc(storeProductReviews.createdAt), desc(storeProductReviews.id))
            .limit(limit),
      },
    };
  },

  returns(db, sp): Built<StoreReturnRow> {
    // "open" = still to decide, receive or refund (the returns queue's default).
    const status = parseSellerReturnFilter(one(sp, "status"));
    const q = parseSearch(one(sp, "q"));
    const term = q ? containsPattern(q) : null;
    const where = and(
      term ? or(ilike(storeOrders.orderNumber, term), ilike(storeOrders.customerName, term), ilike(storeOrders.phone, term)) : undefined,
      status === "all"
        ? undefined
        : status === "open"
          ? inArray(storeReturnRequests.status, ["requested", "approved", "received"])
          : eq(storeReturnRequests.status, status)
    );
    return {
      filters: { status, q },
      exp: {
        resource: "ruxs-store-returns",
        ...SELLER_COLUMNS.returns,
        fetch: (after, limit) =>
          db
            .select({
              id: storeReturnRequests.id,
              ck: cursorText(storeReturnRequests.createdAt),
              createdAt: storeReturnRequests.createdAt,
              status: storeReturnRequests.status,
              orderNumber: storeOrders.orderNumber,
              customerName: storeOrders.customerName,
              phone: storeOrders.phone,
              orderTotalPaise: storeOrders.totalPaise,
              paymentMode: storeOrders.paymentMode,
              paymentStatus: storeOrders.paymentStatus,
              reason: storeReturnRequests.reason,
              adminNote: storeReturnRequests.adminNote,
              approvedAt: storeReturnRequests.approvedAt,
              rejectedAt: storeReturnRequests.rejectedAt,
              receivedAt: storeReturnRequests.receivedAt,
              refundedAt: storeReturnRequests.refundedAt,
            })
            .from(storeReturnRequests)
            .innerJoin(storeOrders, eq(storeReturnRequests.orderId, storeOrders.id))
            .where(and(where, olderThan(storeReturnRequests.createdAt, storeReturnRequests.id, after)))
            .orderBy(desc(storeReturnRequests.createdAt), desc(storeReturnRequests.id))
            .limit(limit),
      },
    };
  },

  audit(db, sp): Built<StoreAuditRow> {
    const entity = parseSearch(one(sp, "entity"));
    const entityId = parseSearch(one(sp, "id"));
    const actor = parseSearch(one(sp, "actor"));
    const action = parseSearch(one(sp, "action"));
    const range = parseFilters(dateRangeFilter, sp);
    const where = and(
      entity ? eq(storeAuditLog.entity, entity) : undefined,
      entityId ? eq(storeAuditLog.entityId, entityId) : undefined,
      actor ? eq(storeAuditLog.actorUserId, actor) : undefined,
      action ? eq(storeAuditLog.action, action) : undefined,
      betweenIstDays(storeAuditLog.createdAt, range)
    );
    return {
      filters: { entity, id: entityId, actor, action, ...range },
      exp: {
        resource: "ruxs-store-audit-log",
        ...SELLER_COLUMNS.audit,
        fetch: (after, limit) =>
          db
            .select({
              id: storeAuditLog.id,
              ck: cursorText(storeAuditLog.createdAt),
              createdAt: storeAuditLog.createdAt,
              actorUserId: storeAuditLog.actorUserId,
              action: storeAuditLog.action,
              entity: storeAuditLog.entity,
              entityId: storeAuditLog.entityId,
              data: storeAuditLog.data,
            })
            .from(storeAuditLog)
            .where(and(where, olderThan(storeAuditLog.createdAt, storeAuditLog.id, after)))
            .orderBy(desc(storeAuditLog.createdAt), desc(storeAuditLog.id))
            .limit(limit),
      },
    };
  },
};

/**
 * Seller-portal operators only (requireSeller, repeated here so this is never
 * reached unguarded). Every finished export is written to the store audit log
 * with its filters and row count, as the old export actions did.
 */
export async function sellerExportResponse(resource: SellerExportResource, sp: URLSearchParams): Promise<Response> {
  const { user } = await requireSeller();
  const db = getDb();
  const { exp, filters } = await BUILDERS[resource](db, sp);
  const used = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== ""));
  return csvExportResponse({
    ...exp,
    onDone: (rows) => writeStoreAudit(db, { actorUserId: user.id, action: `export.${resource}`, entity: "export", data: { ...used, rows } }),
  });
}
