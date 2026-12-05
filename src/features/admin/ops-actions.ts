"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { consumers, kidsReviews, kidsServices, kidsWorkshops, platformAdmins, shopOrders, storeAuditLog, supportTickets, vendors } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { canTransition, type ShopOrderStatus } from "@/core/shop";
import { TICKET_STATUS_LABELS, type TicketStatus } from "@/core/tickets";
import { ticketHistoryLine } from "@/core/admin-lists";
import { moveOrder } from "@/features/shop-orders/lifecycle";
import { updateProviderVerification } from "@/features/kids/safety-service";
import { cancelSession } from "@/features/bookings/session-service";
import { writeOpsAudit } from "./ops-audit";
import {
  adminCancelBookingSchema,
  adminHouseholdNoteSchema,
  adminKidsListingSchema,
  adminKidsReviewSchema,
  adminMoveOrderSchema,
  adminTicketSchema,
  adminVetProviderSchema,
} from "./ops-schemas";

function fail(error: string) {
  return { ok: false as const, error };
}

function firstIssue(e: { issues: { message: string }[] }) {
  return e.issues[0]?.message ?? "Invalid input";
}

/**
 * An admin moves an app order on the store's behalf, or cancels it.
 * Goes through moveOrder, the one place an order changes status: delivery writes
 * the ledger lines once, and cancelling a paid online order flags it refund_due
 * for Payouts. Delivered and closed orders can't be moved, so no ledger row is ever undone here.
 */
export async function adminMoveOrder(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminMoveOrderSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { orderId, to, reason } = parsed.data;
  const db = getDb();

  const [order] = await db
    .select({ status: shopOrders.status, number: shopOrders.number, paymentStatus: shopOrders.paymentStatus, userId: shopOrders.userId })
    .from(shopOrders)
    .where(eq(shopOrders.id, orderId))
    .limit(1);
  if (!order) return fail("Order not found");
  const from = order.status as ShopOrderStatus;
  if (!canTransition(from, to, "admin")) return fail("This order is already closed");
  // An unpaid online order has no money and no store attention yet: it can only be cancelled.
  if (from === "awaiting_payment" && to !== "cancelled") return fail("This order is waiting for payment. It can only be cancelled.");

  const res = await moveOrder({
    orderId,
    vendorId: null,
    to,
    actor: "admin",
    actorId: user.id,
    reason: to === "cancelled" ? `Cancelled by RUXs support: ${reason}` : undefined,
  });
  if (!res.ok) return res;

  await writeOpsAudit(db, {
    actorUserId: user.id,
    action: to === "cancelled" ? "shop_order.cancel" : "shop_order.status",
    entity: "shop_order",
    entityId: orderId,
    data: { label: order.number, from, to: res.finalStatus, ...(reason ? { reason } : {}), ...(to === "cancelled" && order.paymentStatus === "paid" ? { refundDue: true } : {}) },
  });
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath(`/admin/households/${order.userId}`);
  revalidatePath("/admin");
  return { ok: true as const, finalStatus: res.finalStatus, refundDue: to === "cancelled" && order.paymentStatus === "paid" };
}

/**
 * Admin works a ticket: status, priority, the reply the household sees, an
 * internal note and who owns it. Every change is written to the activity log,
 * and notes are appended to the ticket's internal history instead of replacing it.
 */
export async function adminUpdateTicket(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminTicketSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { ticketId, status, priority, resolution, note, assigneeId } = parsed.data;
  const db = getDb();

  const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, ticketId)).limit(1);
  if (!ticket) return fail("Ticket not found");

  const now = new Date();
  const changes: string[] = [];
  const set: Partial<typeof supportTickets.$inferInsert> = {};
  const label = (s: string) => TICKET_STATUS_LABELS[s as TicketStatus] ?? s;

  if (status && status !== ticket.status) {
    const closing = status === "resolved" || status === "closed";
    if (closing && !(resolution ?? ticket.resolution ?? "").trim()) return fail("Write a reply for the household before closing the ticket");
    set.status = status;
    // Stamp when the ticket was first closed; reopening clears it.
    set.resolvedAt = closing ? (ticket.resolvedAt ?? now) : null;
    changes.push(`status ${label(ticket.status)} → ${label(status)}`);
  }
  if (priority && priority !== ticket.priority) {
    set.priority = priority;
    changes.push(`priority ${ticket.priority} → ${priority}`);
  }
  if (resolution !== undefined && resolution !== (ticket.resolution ?? "")) {
    set.resolution = resolution || null;
    changes.push(resolution ? "reply to household updated" : "reply to household cleared");
  }

  let assignee: { id: string; label: string } | null | undefined;
  if (assigneeId !== undefined) {
    if (assigneeId === "") {
      assignee = null;
      changes.push("unassigned");
    } else {
      const [admin] = await db.select().from(platformAdmins).where(eq(platformAdmins.id, assigneeId)).limit(1);
      if (!admin) return fail("That admin no longer exists");
      assignee = { id: admin.id, label: admin.email ?? `Admin ${admin.userId?.slice(0, 8) ?? ""}` };
      changes.push(`assigned to ${assignee.label}`);
    }
  }

  if (changes.length === 0 && !note) return fail("Nothing to save");

  const by = user.primaryEmail ?? `Admin ${user.id.slice(0, 8)}`;
  const line = ticketHistoryLine({ at: now, by, changes, note });
  // Internal history is append-only in practice: newest line first, capped so the column stays small.
  set.adminNotes = [line, ticket.adminNotes ?? ""].filter(Boolean).join("\n").slice(0, 6000);
  set.updatedAt = now;

  try {
    await db.update(supportTickets).set(set).where(eq(supportTickets.id, ticketId));
  } catch (err) {
    console.error("adminUpdateTicket failed", err);
    return fail("Could not save the ticket. Please try again.");
  }

  if (assignee !== undefined) {
    await writeOpsAudit(db, {
      actorUserId: user.id,
      action: "ticket.assign",
      entity: "ticket",
      entityId: ticketId,
      data: { label: ticket.number, assigneeId: assignee?.id ?? null, assignee: assignee?.label ?? null },
    });
  }
  const other = changes.filter((c) => !c.startsWith("assigned to") && c !== "unassigned");
  if (other.length || note) {
    await writeOpsAudit(db, {
      actorUserId: user.id,
      action: set.status ? `ticket.${set.status}` : note && !other.length ? "ticket.note" : "ticket.update",
      entity: "ticket",
      entityId: ticketId,
      data: { label: ticket.number, changes: other, ...(note ? { note } : {}) },
    });
  }

  revalidatePath("/admin/tickets");
  revalidatePath("/admin");
  revalidatePath("/app/tickets");
  revalidatePath(`/admin/households/${ticket.userId}`);
  if (ticket.vendorId) {
    const [v] = await db.select({ slug: vendors.slug }).from(vendors).where(eq(vendors.id, ticket.vendorId)).limit(1);
    if (v) revalidatePath(`/merchant-panel/${v.slug}/disputes`);
  }
  return { ok: true as const };
}

/** An internal note on a household. Admins only; the household never sees it. Insert-only. */
export async function adminAddHouseholdNote(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminHouseholdNoteSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const [person] = await db.select({ name: consumers.name }).from(consumers).where(eq(consumers.userId, parsed.data.userId)).limit(1);
  if (!person) return fail("Household not found");
  try {
    // Strict: a note that was not stored must not look saved.
    await db.insert(storeAuditLog).values({ actorUserId: user.id, action: "household.note", entity: "household", entityId: parsed.data.userId, data: { label: person.name, note: parsed.data.note } });
  } catch (err) {
    console.error("adminAddHouseholdNote failed", err);
    return fail("Could not save the note. Please try again.");
  }
  revalidatePath(`/admin/households/${parsed.data.userId}`);
  return { ok: true as const };
}

/** Hide a parent's review from the provider's public page, or put it back. Never deletes it. */
export async function adminModerateKidsReview(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminKidsReviewSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { reviewId, status, reason } = parsed.data;
  const db = getDb();
  const [row] = await db
    .select({ from: kidsReviews.moderationStatus, vendorName: vendors.name, vendorSlug: vendors.slug })
    .from(kidsReviews)
    .innerJoin(vendors, eq(kidsReviews.vendorId, vendors.id))
    .where(eq(kidsReviews.id, reviewId))
    .limit(1);
  if (!row) return fail("Review not found");
  if (row.from === status) return { ok: true as const };
  await db.update(kidsReviews).set({ moderationStatus: status, updatedAt: new Date() }).where(eq(kidsReviews.id, reviewId));
  await writeOpsAudit(db, {
    actorUserId: user.id,
    action: status === "hidden" ? "kids_review.hide" : "kids_review.publish",
    entity: "kids_review",
    entityId: reviewId,
    data: { label: `Review of ${row.vendorName}`, from: row.from, to: status, ...(reason ? { reason } : {}) },
  });
  revalidatePath("/admin/kids");
  revalidatePath("/app/kids", "layout");
  return { ok: true as const };
}

/** Take a kids class or workshop off the parent app, or put it back. The provider's data is kept. */
export async function adminSetKidsListingLive(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminKidsListingSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { kind, id, live, reason } = parsed.data;
  const db = getDb();
  const now = new Date();

  let label: string;
  if (kind === "service") {
    const [row] = await db.select({ title: kidsServices.title, archivedAt: kidsServices.archivedAt }).from(kidsServices).where(eq(kidsServices.id, id)).limit(1);
    if (!row) return fail("Class not found");
    if (row.archivedAt) return fail("The provider archived this class");
    await db.update(kidsServices).set({ isActive: live, updatedAt: now }).where(eq(kidsServices.id, id));
    label = row.title;
  } else {
    const [row] = await db.select({ title: kidsWorkshops.title, state: kidsWorkshops.publicationState }).from(kidsWorkshops).where(eq(kidsWorkshops.id, id)).limit(1);
    if (!row) return fail("Workshop not found");
    if (row.state === "archived") return fail("The provider archived this workshop");
    await db.update(kidsWorkshops).set({ publicationState: live ? "published" : "draft", updatedAt: now }).where(eq(kidsWorkshops.id, id));
    label = row.title;
  }
  await writeOpsAudit(db, {
    actorUserId: user.id,
    action: `kids_${kind}.${live ? "publish" : "unpublish"}`,
    entity: kind === "service" ? "kids_service" : "kids_workshop",
    entityId: id,
    data: { label, ...(reason ? { reason } : {}) },
  });
  revalidatePath("/admin/kids");
  revalidatePath("/app/kids", "layout");
  return { ok: true as const };
}

/** Vet a kids provider. Rejecting, suspending or flagging needs written notes; every decision is logged. */
export async function adminVetKidsProvider(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminVetProviderSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const data = parsed.data;
  const db = getDb();
  const [vendor] = await db.select({ name: vendors.name, vendorType: vendors.vendorType }).from(vendors).where(eq(vendors.id, data.vendorId)).limit(1);
  if (!vendor) return fail("Provider not found");
  if (!vendor.vendorType.startsWith("kids")) return fail("Only Kids Zone providers are vetted here");

  const result = await updateProviderVerification({
    adminUserId: user.id,
    vendorId: data.vendorId,
    verificationStatus: data.status,
    safetyReviewStatus: data.safetyReviewStatus,
    safetyNotes: data.safetyNotes,
  });
  if (!result.ok) return result;

  await writeOpsAudit(db, {
    actorUserId: user.id,
    action: `kids_provider.${data.status}`,
    entity: "kids_provider",
    entityId: data.vendorId,
    data: { label: vendor.name, verification: data.status, safety: data.safetyReviewStatus, ...(data.safetyNotes ? { reason: data.safetyNotes } : {}) },
  });
  revalidatePath("/admin/kids");
  revalidatePath("/admin");
  revalidatePath("/app/kids", "layout");
  return { ok: true as const };
}

/**
 * An admin cancels an open session. The status and money rules are the shared
 * session service's (an admin cancel refunds a prepaid session in full); this
 * only adds the reason and the activity-log entry.
 */
export async function adminCancelBooking(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminCancelBookingSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { bookingId, reason } = parsed.data;

  const res = await cancelSession({ kind: "booking", id: bookingId, scope: { actor: "admin", userId: user.id }, reason: `Cancelled by RUXs support: ${reason}` });
  if (!res.ok) return fail(res.error);
  if (res.already) return fail("This session is already cancelled");

  const db = getDb();
  await writeOpsAudit(db, {
    actorUserId: user.id,
    action: "booking.cancel",
    entity: "booking",
    entityId: bookingId,
    data: { label: res.session.number, reason, ...(res.refundPaise > 0 ? { refundDue: true, refundPaise: res.refundPaise } : {}) },
  });
  const [v] = await db.select({ slug: vendors.slug }).from(vendors).where(eq(vendors.id, res.session.vendorId)).limit(1);
  if (v) revalidatePath(`/merchant-panel/${v.slug}/bookings`);
  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${bookingId}`);
  revalidatePath(`/app/bookings/${bookingId}`);
  revalidatePath("/app/bookings");
  revalidatePath("/admin");
  return { ok: true as const, refundPaise: res.refundPaise };
}
