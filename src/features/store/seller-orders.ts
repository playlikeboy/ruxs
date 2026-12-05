import "server-only";
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { consumers, storeAuditLog, storeFulfilmentPartners, storeOrderItems, storeOrders, storeProducts, storeReturnRequests } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { calculatePagination } from "@/core/pagination";
import { codAmountToCollect, STORE_ORDER_STATUSES, STORE_RETURN_STATUSES, type StoreOrderStatus, type StorePaymentMode, type StorePaymentStatus, type StoreReturnStatus } from "@/core/store";
import { codRisk, istDayRange, storeOrderWait, type CodRecord, type CodRisk, type StoreOrderSort, type StoreOrderWait } from "@/core/store-ops";
import { todayIST } from "@/core/time";
import { toAdminOrderRow, toAdminReturn } from "./mappers";
import { loadStoreSettings } from "./settings";
import type { AdminAuditEntry, AdminStoreOrderFilter, AdminStoreOrderRow, AdminStoreReturn } from "./types";

/**
 * Seller-portal reads for the orders desk: the filterable order list with
 * waiting times, printable sheets for many orders, the order activity trail
 * with names, one buyer's history, the returns queue and the dashboard's work
 * counts. Every export is admin only. Partner names never leave the portal.
 */

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const BOOKED: StoreOrderStatus[] = ["placed", "packed", "out_for_delivery", "delivered"];

// ─── Order list ──────────────────────────────────────────────────────

export const SELLER_ORDER_FILTERS: AdminStoreOrderFilter[] = [
  "open",
  "placed",
  "to_forward",
  "packed",
  "out_for_delivery",
  "awaiting_payment",
  "refund_due",
  "delivered",
  "cancelled",
  "returned",
  "all",
];

function statusWhere(filter: AdminStoreOrderFilter): SQL | undefined {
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

export interface SellerOrderRow extends AdminStoreOrderRow {
  /** Null when nobody is waiting on this order (finished, cancelled, unpaid). */
  wait: StoreOrderWait | null;
  codToCollectPaise: number;
  trackingNumber: string | null;
}

export interface SellerOrderQuery {
  status?: AdminStoreOrderFilter;
  q?: string;
  page?: number;
  payment?: StorePaymentMode | "all";
  /** A partner id, "none" for orders with no partner, or "all". */
  partner?: string;
  /** India-time days, YYYY-MM-DD; either may be "". */
  from?: string;
  to?: string;
  sort?: StoreOrderSort;
  /** Only orders past their dispatch or delivery promise. */
  late?: boolean;
  /** Only this household's orders. */
  userId?: string;
}

export interface SellerOrderList {
  rows: SellerOrderRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  /** Per status pill, with the search and the other filters applied. */
  counts: Record<AdminStoreOrderFilter, number>;
  /** Open orders past their promise, with the search and the other filters applied. */
  lateCount: number;
  /** Every partner (switched-off ones too: old orders still name them). */
  partners: { id: string; name: string; isActive: boolean }[];
  dispatchDays: number;
}

/**
 * SQL twin of storeOrderWait's `late`: dispatch promised within dispatchDays of
 * placing, delivery within the order's own estimate (7 days when it has none).
 */
function lateWhere(dispatchDays: number, now: Date): SQL {
  const days = Math.max(1, dispatchDays);
  return sql`(
    (${storeOrders.status} in ('placed','packed') and coalesce(${storeOrders.placedAt}, ${storeOrders.createdAt}) < ${now}::timestamptz - make_interval(days => ${days}))
    or (${storeOrders.status} = 'out_for_delivery' and coalesce(${storeOrders.shippedAt}, ${storeOrders.packedAt}, ${storeOrders.placedAt}, ${storeOrders.createdAt}) < ${now}::timestamptz - make_interval(days => greatest(1, coalesce(${storeOrders.etaMaxDays}, 7))))
  )`;
}

/** /seller-portal/orders. Search matches order number, name, phone, PIN code and tracking number. */
export async function getSellerOrders(opts: SellerOrderQuery = {}): Promise<SellerOrderList> {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const settings = await loadStoreSettings(db);
  const status = opts.status ?? "open";
  const q = opts.q?.trim();
  const sort = opts.sort ?? "newest";
  const { start, end } = istDayRange(opts.from ?? "", opts.to ?? "");
  const narrowed = and(
    q
      ? or(
          ilike(storeOrders.orderNumber, likePattern(q)),
          ilike(storeOrders.customerName, likePattern(q)),
          ilike(storeOrders.phone, likePattern(q)),
          ilike(storeOrders.shipPincode, likePattern(q)),
          ilike(storeOrders.trackingNumber, likePattern(q))
        )
      : undefined,
    opts.payment && opts.payment !== "all" ? eq(storeOrders.paymentMode, opts.payment) : undefined,
    !opts.partner || opts.partner === "all" ? undefined : opts.partner === "none" ? isNull(storeOrders.partnerId) : eq(storeOrders.partnerId, opts.partner),
    start ? gte(storeOrders.createdAt, start) : undefined,
    end ? lt(storeOrders.createdAt, end) : undefined,
    opts.userId ? eq(storeOrders.userId, opts.userId) : undefined
  );
  const late = lateWhere(settings.dispatchDays, now);
  const where = and(narrowed, statusWhere(status), opts.late ? late : undefined);

  // One pass over the narrowed orders gives every pill its count.
  const [[tally], [totalRow], partners] = await Promise.all([
    db
      .select({
        all: count(),
        open: sql<number>`count(*) filter (where ${storeOrders.status} in ('placed','packed','out_for_delivery'))::int`,
        refundDue: sql<number>`count(*) filter (where ${storeOrders.paymentStatus} = 'refund_due')::int`,
        toForward: sql<number>`count(*) filter (where ${storeOrders.status} in ('placed','packed') and ${storeOrders.partnerId} is null)::int`,
        late: sql<number>`count(*) filter (where ${late})::int`,
        ...Object.fromEntries(STORE_ORDER_STATUSES.map((s) => [s, sql<number>`count(*) filter (where ${storeOrders.status} = ${s})::int`])),
      })
      .from(storeOrders)
      .where(narrowed),
    db.select({ n: count() }).from(storeOrders).where(where),
    db
      .select({ id: storeFulfilmentPartners.id, name: storeFulfilmentPartners.name, isActive: storeFulfilmentPartners.isActive })
      .from(storeFulfilmentPartners)
      .orderBy(asc(storeFulfilmentPartners.name)),
  ]);
  const total = totalRow?.n ?? 0;
  const first = calculatePagination(total, { page: opts.page, defaultPageSize: 25, maxPageSize: 100 });
  // A page past the end (the list shrank after a bulk action) shows the last page, not an empty one.
  const pg = first.totalPages > 0 && first.page > first.totalPages ? calculatePagination(total, { page: first.totalPages, defaultPageSize: 25, maxPageSize: 100 }) : first;

  // The id tie-break keeps pages stable when two orders share a timestamp or total.
  const order =
    sort === "oldest"
      ? [asc(storeOrders.createdAt), asc(storeOrders.id)]
      : sort === "total_high"
        ? [desc(storeOrders.totalPaise), desc(storeOrders.createdAt), desc(storeOrders.id)]
        : sort === "total_low"
          ? [asc(storeOrders.totalPaise), desc(storeOrders.createdAt), desc(storeOrders.id)]
          : [desc(storeOrders.createdAt), desc(storeOrders.id)];
  const rows = await db
    .select()
    .from(storeOrders)
    .where(where)
    .orderBy(...order)
    .limit(pg.pageSize)
    .offset(pg.offset);

  const ids = rows.map((r) => r.id);
  const units = ids.length
    ? await db
        .select({ orderId: storeOrderItems.orderId, n: sql<number>`sum(${storeOrderItems.qty})::int` })
        .from(storeOrderItems)
        .where(inArray(storeOrderItems.orderId, ids))
        .groupBy(storeOrderItems.orderId)
    : [];
  const unitsBy = new Map(units.map((u) => [u.orderId, u.n]));
  const partnerName = new Map(partners.map((p) => [p.id, p.name]));

  const t = (tally ?? {}) as Record<string, number>;
  const counts = Object.fromEntries(
    SELLER_ORDER_FILTERS.map((f) => [f, f === "all" ? (t.all ?? 0) : f === "open" ? (t.open ?? 0) : f === "refund_due" ? (t.refundDue ?? 0) : f === "to_forward" ? (t.toForward ?? 0) : (t[f] ?? 0)])
  ) as Record<AdminStoreOrderFilter, number>;

  return {
    rows: rows.map((o) => ({
      ...toAdminOrderRow(o, unitsBy.get(o.id) ?? 0, o.partnerId ? (partnerName.get(o.partnerId) ?? null) : null),
      wait: storeOrderWait(
        { status: o.status as StoreOrderStatus, createdAt: o.createdAt, placedAt: o.placedAt, packedAt: o.packedAt, shippedAt: o.shippedAt, etaMaxDays: o.etaMaxDays },
        settings.dispatchDays,
        now
      ),
      codToCollectPaise: codAmountToCollect({ paymentMode: o.paymentMode as StorePaymentMode, paymentStatus: o.paymentStatus as StorePaymentStatus, totalPaise: o.totalPaise }),
      trackingNumber: o.trackingNumber,
    })),
    total,
    page: pg.page,
    pageSize: pg.pageSize,
    totalPages: pg.totalPages,
    counts,
    lateCount: t.late ?? 0,
    partners,
    dispatchDays: settings.dispatchDays,
  };
}

// ─── Printable sheets ────────────────────────────────────────────────

export interface SellerOrderSheet {
  id: string;
  orderNumber: string;
  status: StoreOrderStatus;
  paymentMode: StorePaymentMode;
  paymentStatus: StorePaymentStatus;
  createdAt: Date;
  placedAt: Date | null;
  deliveredAt: Date | null;
  customerName: string;
  phone: string;
  address: string;
  shipTo: { line1: string; line2: string; landmark: string; city: string; state: string; pincode: string } | null;
  notes: string | null;
  trackingNumber: string | null;
  items: { id: string; name: string; sku: string | null; qty: number; unitPricePaise: number; lineTotalPaise: number }[];
  subtotalPaise: number;
  discountPaise: number;
  couponCode: string | null;
  deliveryFeePaise: number;
  totalPaise: number;
  codToCollectPaise: number;
}

/** Most orders one print run takes. */
export const SELLER_PRINT_MAX = 50;

/**
 * What an invoice or packing slip prints, for up to 50 orders, in the order
 * the ids were given. Carries no partner and no courier name: both sheets can
 * end up in a household's hands.
 */
export async function getSellerOrderSheets(orderIds: string[]): Promise<SellerOrderSheet[]> {
  await requireAdmin();
  const ids = [...new Set(orderIds)].slice(0, SELLER_PRINT_MAX);
  if (ids.length === 0) return [];
  const db = getDb();
  const [orders, items] = await Promise.all([
    db.select().from(storeOrders).where(inArray(storeOrders.id, ids)),
    db
      .select({ item: storeOrderItems, sku: storeProducts.sku })
      .from(storeOrderItems)
      .leftJoin(storeProducts, eq(storeOrderItems.productId, storeProducts.id))
      .where(inArray(storeOrderItems.orderId, ids))
      .orderBy(asc(storeOrderItems.name)),
  ]);
  const itemsBy = new Map<string, SellerOrderSheet["items"]>();
  for (const { item, sku } of items) {
    const list = itemsBy.get(item.orderId) ?? [];
    list.push({ id: item.id, name: item.name, sku, qty: item.qty, unitPricePaise: item.unitPricePaise, lineTotalPaise: item.lineTotalPaise });
    itemsBy.set(item.orderId, list);
  }
  const byId = new Map(orders.map((o) => [o.id, o]));
  return ids.flatMap((id) => {
    const o = byId.get(id);
    if (!o) return [];
    const paymentMode = o.paymentMode as StorePaymentMode;
    const paymentStatus = o.paymentStatus as StorePaymentStatus;
    return [
      {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status as StoreOrderStatus,
        paymentMode,
        paymentStatus,
        createdAt: o.createdAt,
        placedAt: o.placedAt,
        deliveredAt: o.deliveredAt,
        customerName: o.customerName,
        phone: o.phone,
        address: o.address,
        shipTo:
          o.shipLine1 && o.shipCity && o.shipState && o.shipPincode
            ? { line1: o.shipLine1, line2: o.shipLine2 ?? "", landmark: o.shipLandmark ?? "", city: o.shipCity, state: o.shipState, pincode: o.shipPincode }
            : null,
        notes: o.notes,
        trackingNumber: o.trackingNumber,
        items: itemsBy.get(o.id) ?? [],
        subtotalPaise: o.subtotalPaise,
        discountPaise: o.discountPaise,
        couponCode: o.couponCode,
        deliveryFeePaise: o.deliveryFeePaise,
        totalPaise: o.totalPaise,
        codToCollectPaise: codAmountToCollect({ paymentMode, paymentStatus, totalPaise: o.totalPaise }),
      },
    ];
  });
}

// ─── Order activity ──────────────────────────────────────────────────

export interface SellerOrderActivity {
  /** Everything recorded against the order and its return requests, oldest first. */
  audit: AdminAuditEntry[];
  /** User id → the name to show for it. Ids with no profile are left out. */
  actorNames: Record<string, string>;
}

/** The full audit trail of one order (and of its return requests), with the people behind it named. */
export async function getSellerOrderActivity(orderId: string): Promise<SellerOrderActivity> {
  await requireAdmin();
  const db = getDb();
  const returns = await db.select({ id: storeReturnRequests.id }).from(storeReturnRequests).where(eq(storeReturnRequests.orderId, orderId));
  const returnIds = returns.map((r) => r.id);
  const rows = await db
    .select()
    .from(storeAuditLog)
    .where(
      or(
        and(eq(storeAuditLog.entity, "order"), eq(storeAuditLog.entityId, orderId)),
        returnIds.length ? and(eq(storeAuditLog.entity, "return"), inArray(storeAuditLog.entityId, returnIds)) : undefined
      )
    )
    .orderBy(asc(storeAuditLog.createdAt))
    .limit(200);
  const actorIds = [...new Set(rows.map((r) => r.actorUserId).filter((id) => id !== "system"))];
  const people = actorIds.length
    ? await db.select({ userId: consumers.userId, name: consumers.name, email: consumers.email }).from(consumers).where(inArray(consumers.userId, actorIds))
    : [];
  const actorNames: Record<string, string> = {};
  for (const p of people) {
    const label = p.name?.trim() || p.email?.trim();
    if (label) actorNames[p.userId] = label;
  }
  return {
    audit: rows.map((a) => ({ id: a.id, actorUserId: a.actorUserId, action: a.action, entity: a.entity, entityId: a.entityId, data: a.data, createdAt: a.createdAt })),
    actorNames,
  };
}

// ─── One buyer ───────────────────────────────────────────────────────

export interface SellerCustomerSummary {
  userId: string;
  /** As typed on their latest order. */
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  state: string | null;
  /** Booked orders: placed, packed, out for delivery or delivered. */
  orders: number;
  /** Total of the booked orders. */
  spentPaise: number;
  allOrders: number;
  cancelled: number;
  returned: number;
  firstOrderAt: Date;
  lastOrderAt: Date;
  cod: CodRecord;
  codRisk: CodRisk;
  /** Unpaid COD money on orders still on their way. */
  codOpenPaise: number;
  refundDuePaise: number;
}

/** SQL for a buyer's COD record. A refused parcel is a COD order that went out and was returned without ever being delivered. */
export const codRecordColumns = {
  codDelivered: sql<number>`count(*) filter (where ${storeOrders.paymentMode} = 'cod' and ${storeOrders.status} = 'delivered')::int`,
  codRefused: sql<number>`count(*) filter (where ${storeOrders.paymentMode} = 'cod' and ${storeOrders.status} = 'returned' and ${storeOrders.deliveredAt} is null)::int`,
  codCancelled: sql<number>`count(*) filter (where ${storeOrders.paymentMode} = 'cod' and ${storeOrders.status} = 'cancelled')::int`,
};

/** /seller-portal/customers/[id]: lifetime totals and the COD record of one household. Null when it never ordered. */
export async function getSellerCustomer(userId: string): Promise<SellerCustomerSummary | null> {
  await requireAdmin();
  const db = getDb();
  const booked = inArray(storeOrders.status, BOOKED);
  const [[agg], [latest]] = await Promise.all([
    db
      .select({
        allOrders: count(),
        orders: sql<number>`count(*) filter (where ${booked})::int`,
        spentPaise: sql<number>`coalesce(sum(${storeOrders.totalPaise}) filter (where ${booked}), 0)`.mapWith(Number),
        cancelled: sql<number>`count(*) filter (where ${storeOrders.status} = 'cancelled')::int`,
        returned: sql<number>`count(*) filter (where ${storeOrders.status} = 'returned')::int`,
        firstOrderAt: sql<Date>`min(${storeOrders.createdAt})`.mapWith(storeOrders.createdAt),
        lastOrderAt: sql<Date>`max(${storeOrders.createdAt})`.mapWith(storeOrders.createdAt),
        codOpenPaise: sql<number>`coalesce(sum(${storeOrders.totalPaise}) filter (where ${storeOrders.paymentMode} = 'cod' and ${storeOrders.paymentStatus} = 'unpaid' and ${storeOrders.status} in ('placed','packed','out_for_delivery')), 0)`.mapWith(Number),
        refundDuePaise: sql<number>`coalesce(sum(${storeOrders.totalPaise}) filter (where ${storeOrders.paymentStatus} = 'refund_due'), 0)`.mapWith(Number),
        ...codRecordColumns,
      })
      .from(storeOrders)
      .where(eq(storeOrders.userId, userId)),
    db
      .select({ o: storeOrders, email: consumers.email })
      .from(storeOrders)
      .leftJoin(consumers, eq(consumers.userId, storeOrders.userId))
      .where(eq(storeOrders.userId, userId))
      .orderBy(desc(storeOrders.createdAt))
      .limit(1),
  ]);
  if (!agg || agg.allOrders === 0 || !latest) return null;
  const cod: CodRecord = { delivered: agg.codDelivered, refused: agg.codRefused, cancelled: agg.codCancelled };
  return {
    userId,
    name: latest.o.customerName,
    phone: latest.o.phone,
    email: latest.o.customerEmail ?? latest.email ?? null,
    city: latest.o.shipCity,
    state: latest.o.shipState,
    orders: agg.orders,
    spentPaise: agg.spentPaise,
    allOrders: agg.allOrders,
    cancelled: agg.cancelled,
    returned: agg.returned,
    firstOrderAt: agg.firstOrderAt,
    lastOrderAt: agg.lastOrderAt,
    cod,
    codRisk: codRisk(cod),
    codOpenPaise: agg.codOpenPaise,
    refundDuePaise: agg.refundDuePaise,
  };
}

// ─── Returns queue ───────────────────────────────────────────────────

export type SellerReturnFilter = StoreReturnStatus | "all" | "open";

/** Returns the team still has to act on: decide, receive the parcel, or refund. */
const OPEN_RETURNS: StoreReturnStatus[] = ["requested", "approved", "received"];

export function parseSellerReturnFilter(v: string | string[] | undefined): SellerReturnFilter {
  const s = Array.isArray(v) ? v[0] : v;
  return s === "all" || s === "open" || (STORE_RETURN_STATUSES as readonly string[]).includes(s ?? "") ? (s as SellerReturnFilter) : "open";
}

export interface SellerReturnRow extends AdminStoreReturn {
  /** What came in the box, so the reason can be judged without opening the order. */
  items: { name: string; qty: number }[];
  deliveredAt: Date | null;
  /** Whole hours since the return last moved a step. */
  stepHours: number;
}

export interface SellerReturnList {
  rows: SellerReturnRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: Record<SellerReturnFilter, number>;
}

/** /seller-portal/returns. Default filter `open`: oldest first, so nothing waits unseen. */
export async function getSellerReturns(opts: { status?: SellerReturnFilter; q?: string; page?: number } = {}): Promise<SellerReturnList> {
  await requireAdmin();
  const db = getDb();
  const now = Date.now();
  const status = opts.status ?? "open";
  const q = opts.q?.trim();
  const search = q ? or(ilike(storeOrders.orderNumber, likePattern(q)), ilike(storeOrders.customerName, likePattern(q)), ilike(storeOrders.phone, likePattern(q))) : undefined;
  const byStatus = status === "all" ? undefined : status === "open" ? inArray(storeReturnRequests.status, OPEN_RETURNS) : eq(storeReturnRequests.status, status);
  const where = and(search, byStatus);
  const joined = () => db.select({ n: count() }).from(storeReturnRequests).innerJoin(storeOrders, eq(storeReturnRequests.orderId, storeOrders.id));
  const [[totalRow], tally] = await Promise.all([
    joined().where(where),
    db
      .select({ status: storeReturnRequests.status, n: count() })
      .from(storeReturnRequests)
      .innerJoin(storeOrders, eq(storeReturnRequests.orderId, storeOrders.id))
      .where(search)
      .groupBy(storeReturnRequests.status),
  ]);
  const total = totalRow?.n ?? 0;
  const first = calculatePagination(total, { page: opts.page, defaultPageSize: 25, maxPageSize: 100 });
  const pg = first.totalPages > 0 && first.page > first.totalPages ? calculatePagination(total, { page: first.totalPages, defaultPageSize: 25, maxPageSize: 100 }) : first;
  const rows = await db
    .select({ r: storeReturnRequests, o: storeOrders })
    .from(storeReturnRequests)
    .innerJoin(storeOrders, eq(storeReturnRequests.orderId, storeOrders.id))
    .where(where)
    .orderBy(status === "open" ? asc(storeReturnRequests.createdAt) : desc(storeReturnRequests.createdAt), asc(storeReturnRequests.id))
    .limit(pg.pageSize)
    .offset(pg.offset);
  const orderIds = [...new Set(rows.map((r) => r.o.id))];
  const items = orderIds.length
    ? await db
        .select({ orderId: storeOrderItems.orderId, name: storeOrderItems.name, qty: storeOrderItems.qty })
        .from(storeOrderItems)
        .where(inArray(storeOrderItems.orderId, orderIds))
        .orderBy(asc(storeOrderItems.name))
    : [];
  const itemsBy = new Map<string, { name: string; qty: number }[]>();
  for (const it of items) itemsBy.set(it.orderId, [...(itemsBy.get(it.orderId) ?? []), { name: it.name, qty: it.qty }]);

  const counts = { all: 0, open: 0, requested: 0, approved: 0, rejected: 0, received: 0, refunded: 0 } as Record<SellerReturnFilter, number>;
  for (const s of tally) {
    if ((STORE_RETURN_STATUSES as readonly string[]).includes(s.status)) counts[s.status as StoreReturnStatus] = s.n;
    if ((OPEN_RETURNS as string[]).includes(s.status)) counts.open += s.n;
    counts.all += s.n;
  }
  return {
    rows: rows.map(({ r, o }) => ({
      ...toAdminReturn(r, o),
      items: itemsBy.get(o.id) ?? [],
      deliveredAt: o.deliveredAt,
      stepHours: Math.max(0, Math.floor((now - r.updatedAt.getTime()) / 3_600_000)),
    })),
    total,
    page: pg.page,
    pageSize: pg.pageSize,
    totalPages: pg.totalPages,
    counts,
  };
}

// ─── Dashboard work counts ───────────────────────────────────────────

export interface SellerWorkQueue {
  /** New orders nobody has packed yet. */
  toPack: { orders: number; oldestAt: Date | null; oldestHours: number | null };
  /** Packed, waiting to leave. */
  toDispatch: { orders: number; oldestAt: Date | null; oldestHours: number | null };
  /** Open orders past the dispatch or delivery promise. */
  late: number;
  /** New or packed orders with no partner. */
  toForward: number;
  outForDelivery: number;
  /** Cash the riders still have to bring back: unpaid COD orders that are out for delivery. */
  codOut: { orders: number; paise: number };
  /** Unpaid COD on every open order (new, packed and out for delivery). */
  codOpen: { orders: number; paise: number };
  refundDue: { orders: number; paise: number };
  returns: { requested: number; approved: number; received: number };
  /** Booked orders placed today, India time. */
  today: { orders: number; paise: number };
  dispatchDays: number;
}

/** The dashboard's "what needs doing now" numbers, in two queries. */
export async function getSellerWorkQueue(): Promise<SellerWorkQueue> {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const settings = await loadStoreSettings(db);
  const todayStart = new Date(`${todayIST(now)}T00:00:00+05:30`);
  const codUnpaid = sql`${storeOrders.paymentMode} = 'cod' and ${storeOrders.paymentStatus} = 'unpaid'`;
  const sumWhere = (cond: SQL) => sql<number>`coalesce(sum(${storeOrders.totalPaise}) filter (where ${cond}), 0)`.mapWith(Number);
  const countWhere = (cond: SQL) => sql<number>`count(*) filter (where ${cond})::int`;
  const oldest = (cond: SQL) => sql<Date | null>`min(coalesce(${storeOrders.placedAt}, ${storeOrders.createdAt})) filter (where ${cond})`.mapWith(storeOrders.createdAt);
  const placed = sql`${storeOrders.status} = 'placed'`;
  const packed = sql`${storeOrders.status} = 'packed'`;
  const out = sql`${storeOrders.status} = 'out_for_delivery'`;
  const open = sql`${storeOrders.status} in ('placed','packed','out_for_delivery')`;
  const refund = sql`${storeOrders.paymentStatus} = 'refund_due'`;
  const today = sql`${storeOrders.createdAt} >= ${todayStart}::timestamptz and ${storeOrders.status} in ('placed','packed','out_for_delivery','delivered')`;
  const [[o], returns] = await Promise.all([
    db
      .select({
        toPack: countWhere(placed),
        toPackOldest: oldest(placed),
        toDispatch: countWhere(packed),
        toDispatchOldest: oldest(packed),
        late: countWhere(lateWhere(settings.dispatchDays, now)),
        toForward: countWhere(sql`${storeOrders.status} in ('placed','packed') and ${storeOrders.partnerId} is null`),
        outForDelivery: countWhere(out),
        codOutOrders: countWhere(sql`${out} and ${codUnpaid}`),
        codOutPaise: sumWhere(sql`${out} and ${codUnpaid}`),
        codOpenOrders: countWhere(sql`${open} and ${codUnpaid}`),
        codOpenPaise: sumWhere(sql`${open} and ${codUnpaid}`),
        refundOrders: countWhere(refund),
        refundPaise: sumWhere(refund),
        todayOrders: countWhere(today),
        todayPaise: sumWhere(today),
      })
      .from(storeOrders),
    db.select({ status: storeReturnRequests.status, n: count() }).from(storeReturnRequests).where(inArray(storeReturnRequests.status, OPEN_RETURNS)).groupBy(storeReturnRequests.status),
  ]);
  const ret = { requested: 0, approved: 0, received: 0 };
  const hoursSince = (at: Date | null | undefined) => (at ? Math.max(0, Math.floor((now.getTime() - at.getTime()) / 3_600_000)) : null);
  for (const r of returns) if (r.status in ret) ret[r.status as keyof typeof ret] = r.n;
  return {
    toPack: { orders: o?.toPack ?? 0, oldestAt: o?.toPackOldest ?? null, oldestHours: hoursSince(o?.toPackOldest) },
    toDispatch: { orders: o?.toDispatch ?? 0, oldestAt: o?.toDispatchOldest ?? null, oldestHours: hoursSince(o?.toDispatchOldest) },
    late: o?.late ?? 0,
    toForward: o?.toForward ?? 0,
    outForDelivery: o?.outForDelivery ?? 0,
    codOut: { orders: o?.codOutOrders ?? 0, paise: o?.codOutPaise ?? 0 },
    codOpen: { orders: o?.codOpenOrders ?? 0, paise: o?.codOpenPaise ?? 0 },
    refundDue: { orders: o?.refundOrders ?? 0, paise: o?.refundPaise ?? 0 },
    returns: ret,
    today: { orders: o?.todayOrders ?? 0, paise: o?.todayPaise ?? 0 },
    dispatchDays: settings.dispatchDays,
  };
}
