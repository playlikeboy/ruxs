"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { storeOrders, storeReturnRequests } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { codAmountToCollect, STORE_STATUS_LABELS, type StoreOrderStatus, type StorePaymentMode, type StorePaymentStatus } from "@/core/store";
import { STORE_BULK_FROM, STORE_BULK_STATUSES, type StoreBulkStatus } from "@/core/store-ops";
import { writeStoreAudit } from "./audit";
import { transitionStoreOrder } from "./settle";
import type { StoreActionResult } from "./types";

/**
 * Orders-desk actions of the seller portal: bulk status moves, marking an
 * order returned with a stock choice, and the insert-only internal notes.
 * Every action is admin only and audited. Money never moves here.
 */

const SHOP = "/app/kids/shop";
const PORTAL = "/seller-portal";
const id = z.string().trim().min(1).max(80);

const bulkStatusSchema = z.object({
  orderIds: z.array(id).min(1, "Tick at least one order").max(50, "Update up to 50 orders at a time"),
  to: z.enum(STORE_BULK_STATUSES),
});

const markReturnedSchema = z.object({
  orderId: id,
  /** Put the units back on the shelf (off for damaged or opened goods). */
  restock: z.boolean(),
});

const noteSchema = z.object({
  orderId: id,
  note: z.string().trim().min(2, "Write the note first").max(500, "Keep the note under 500 characters"),
});

function fail(error: string) {
  return { ok: false as const, error };
}

function firstIssue(err: { issues: { message: string }[] }, fallback = "Check the details and try again") {
  return err.issues[0]?.message ?? fallback;
}

function revalidateOrders(orderIds: string[]) {
  for (const orderId of orderIds) {
    revalidatePath(`${PORTAL}/orders/${orderId}`);
    revalidatePath(`${SHOP}/orders/${orderId}`);
  }
  revalidatePath(`${PORTAL}/orders`);
  revalidatePath(`${SHOP}/orders`);
  revalidatePath(PORTAL);
}

export interface BulkStatusSkipped {
  orderId: string;
  orderNumber: string | null;
  error: string;
}

/**
 * Moves up to 50 orders one step along: new → packed → out for delivery →
 * delivered. Each order goes through the same row-locked status machine as a
 * single update, so an order that has moved on (or was cancelled) is skipped
 * and listed, never forced. Marking COD orders delivered records their cash as
 * collected; `codCollectedPaise` is that total.
 */
export async function bulkUpdateStoreOrderStatus(
  input: unknown
): Promise<StoreActionResult<{ to: StoreBulkStatus; moved: number; codCollectedPaise: number; skipped: BulkStatusSkipped[] }>> {
  const { user } = await requireAdmin();
  const parsed = bulkStatusSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const to = parsed.data.to;
  const orderIds = [...new Set(parsed.data.orderIds)];
  const orders = await db
    .select({ id: storeOrders.id, orderNumber: storeOrders.orderNumber, status: storeOrders.status, paymentMode: storeOrders.paymentMode, paymentStatus: storeOrders.paymentStatus, totalPaise: storeOrders.totalPaise })
    .from(storeOrders)
    .where(inArray(storeOrders.id, orderIds));
  const byId = new Map(orders.map((o) => [o.id, o]));
  const needs = STORE_BULK_FROM[to];
  const skipped: BulkStatusSkipped[] = [];
  const movedIds: string[] = [];
  let codCollectedPaise = 0;
  for (const orderId of orderIds) {
    const order = byId.get(orderId);
    if (!order) {
      skipped.push({ orderId, orderNumber: null, error: "Order not found" });
      continue;
    }
    if (order.status !== needs) {
      skipped.push({ orderId, orderNumber: order.orderNumber, error: `Is ${STORE_STATUS_LABELS[order.status as StoreOrderStatus] ?? order.status}, not ${STORE_STATUS_LABELS[needs]}` });
      continue;
    }
    const r = await transitionStoreOrder(db, { orderId, to, actor: "admin", actorId: user.id });
    if (!r.ok) {
      skipped.push({ orderId, orderNumber: order.orderNumber, error: r.error });
      continue;
    }
    movedIds.push(orderId);
    if (to === "delivered") {
      codCollectedPaise += codAmountToCollect({ paymentMode: order.paymentMode as StorePaymentMode, paymentStatus: order.paymentStatus as StorePaymentStatus, totalPaise: order.totalPaise });
    }
    await writeStoreAudit(db, {
      actorUserId: user.id,
      action: "order.status",
      entity: "order",
      entityId: orderId,
      data: { from: r.from, to: r.to, paymentStatus: r.paymentStatus, restocked: r.restocked, bulk: true },
    });
  }
  revalidateOrders(movedIds);
  return { ok: true, to, moved: movedIds.length, codCollectedPaise, skipped };
}

/**
 * Marks an order returned from its own page: a parcel that came back
 * undelivered, or a return agreed outside the app. `restock` decides whether
 * the units go back on the shelf. An order with a live return request must be
 * closed through that request instead, so the two never disagree.
 */
export async function markStoreOrderReturned(input: unknown): Promise<StoreActionResult<{ restocked: boolean; paymentStatus: StorePaymentStatus }>> {
  const { user } = await requireAdmin();
  const parsed = markReturnedSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid order");
  const db = getDb();
  const { orderId, restock } = parsed.data;
  const [live] = await db
    .select({ id: storeReturnRequests.id })
    .from(storeReturnRequests)
    .where(and(eq(storeReturnRequests.orderId, orderId), inArray(storeReturnRequests.status, ["requested", "approved"])))
    .limit(1);
  if (live) return fail("This order has an open return request. Use its Approve and Mark received steps instead.");
  const r = await transitionStoreOrder(db, { orderId, to: "returned", actor: "admin", actorId: user.id, restockReturn: restock });
  if (!r.ok) return fail(r.error);
  await writeStoreAudit(db, {
    actorUserId: user.id,
    action: "order.status",
    entity: "order",
    entityId: r.orderId,
    data: { from: r.from, to: r.to, paymentStatus: r.paymentStatus, restocked: r.restocked },
  });
  revalidateOrders([r.orderId]);
  if (r.restocked) {
    revalidatePath(SHOP, "layout");
    revalidatePath(`${PORTAL}/products`);
    revalidatePath(`${PORTAL}/inventory`);
  }
  return { ok: true, restocked: r.restocked, paymentStatus: r.paymentStatus };
}

/**
 * Adds a dated, signed internal note to an order. Notes live in the insert-only
 * audit log: they can't be edited or removed, and households never see them.
 */
export async function addStoreOrderNote(input: unknown): Promise<StoreActionResult> {
  const { user } = await requireAdmin();
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const [order] = await db.select({ id: storeOrders.id, orderNumber: storeOrders.orderNumber }).from(storeOrders).where(eq(storeOrders.id, parsed.data.orderId)).limit(1);
  if (!order) return fail("Order not found");
  try {
    await writeStoreAudit(db, { actorUserId: user.id, action: "order.note", entity: "order", entityId: order.id, data: { orderNumber: order.orderNumber, note: parsed.data.note } }, { strict: true });
  } catch (err) {
    console.error("[store] order note failed", err instanceof Error ? err.message : err);
    return fail("Could not save the note. Please try again.");
  }
  revalidatePath(`${PORTAL}/orders/${order.id}`);
  return { ok: true };
}
