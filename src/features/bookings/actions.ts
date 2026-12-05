"use server";

import { notifyAfter, notifyVendorAfter } from "@/features/notifications/dispatch";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { and, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { availabilityBlocks, availabilityRules, bookings, categories, services, vendors } from "@/db/schema";
import { requireUser, requireVendorAccess } from "@/lib/auth/session";
import { isValidRule, openSlots, rulesOverlap } from "@/core/booking";
import { allowedCategoryIds, canUseModule, toVendorType } from "@/core/vendor-types";
import { hasItemTable, provisionItemDetails } from "@/features/vendor-types/tables";
import { rupeesToPaise } from "@/core/money";
import { todayIST } from "@/core/time";
import { addressLine, deliveryCheck, ensureCustomer, loadProfile } from "@/features/consumer/household";
import { getBookableService } from "./queries";
import { cancelSession, closeSession, collectCash } from "./session-service";
import {
  availabilitySchema,
  bookingIdSchema,
  bookingRulesSchema,
  bookSessionSchema,
  collectCashSchema,
  markBookingSchema,
  removeTimeOffSchema,
  saveServiceSchema,
  serviceIdSchema,
  timeOffSchema,
} from "./schemas";

const HOLD_MINUTES = 15;
/** Upcoming unpaid sessions one household may hold with one provider. */
const MAX_UNPAID_UPCOMING_BOOKINGS = 3;

function fail(error: string) {
  return { ok: false as const, error };
}

function bookingNumber(date: string): string {
  return `BK-${date.slice(5, 7)}${date.slice(8, 10)}-${crypto.randomBytes(3).toString("hex").slice(0, 5).toUpperCase()}`;
}

function revalidateProvider(slug: string) {
  revalidatePath(`/merchant-panel/${slug}`, "layout");
  revalidatePath(`/app/store/${slug}`);
}

/** Book one session. Online payment holds the slot for 15 minutes until Razorpay confirms. */
export async function bookSession(input: unknown) {
  const parsed = bookSessionSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid booking");

  const user = await requireUser();
  const profile = await loadProfile(user.id);
  if (!profile) return fail("Add your address and phone before booking");
  const data = parsed.data;
  const db = getDb();

  const [already] = await db.select({ id: bookings.id, userId: bookings.userId }).from(bookings).where(eq(bookings.clientKey, data.clientKey)).limit(1);
  if (already) return already.userId === user.id ? { ok: true as const, bookingId: already.id } : fail("Please try again");

  const found = await getBookableService(data.serviceId);
  if (!found) return fail("This service is not available right now");
  const { service, vendor } = found;
  if (!vendor.acceptingOrders) return fail(`${vendor.name} is not taking bookings right now`);
  if (!service.modes.includes(data.mode)) return fail("Pick a session type this service offers");

  // Unpaid upcoming sessions block the provider's calendar for everyone else, so
  // one household can only hold a few at a time with one provider.
  const holdNow = new Date();
  const [unpaid] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bookings)
    .where(
      and(
        eq(bookings.userId, user.id),
        eq(bookings.vendorId, vendor.id),
        ne(bookings.paymentStatus, "paid"),
        gt(bookings.startsAt, holdNow),
        or(eq(bookings.status, "confirmed"), and(eq(bookings.status, "held"), gt(bookings.heldUntil, holdNow)))
      )
    );
  if ((unpaid?.n ?? 0) >= MAX_UNPAID_UPCOMING_BOOKINGS) {
    return fail(`You already have ${MAX_UNPAID_UPCOMING_BOOKINGS} upcoming unpaid sessions with ${vendor.name}. Pay for or cancel one first.`);
  }
  if (data.mode === "home") {
    const outOfArea = await deliveryCheck(vendor, profile);
    if (outOfArea) {
      return fail(outOfArea.startsWith("Set") ? outOfArea : "This provider doesn't do home visits at your address. Try a studio or online session.");
    }
  }

  const startsAt = new Date(data.startsAt);
  const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
  const date = todayIST(startsAt);
  const now = new Date();
  const online = data.paymentMode === "online";
  const number = bookingNumber(date);

  try {
    const bookingId = await db.transaction(async (tx) => {
      // One booking at a time per provider, so two people can't take the same slot.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${vendor.id}))`);

      // Release unpaid holds that ran out.
      await tx
        .update(bookings)
        .set({ status: "cancelled", cancelReason: "Payment not completed in time", cancelledBy: "system", cancelledAt: now, updatedAt: now })
        .where(and(eq(bookings.vendorId, vendor.id), eq(bookings.status, "held"), lt(bookings.heldUntil, now)));

      // Re-check the slot against the provider's hours, time off and live bookings.
      // One connection per transaction: run these in turn (pg queues overlapping queries on one client and pg@9 drops that).
      const rules = await tx.select().from(availabilityRules).where(eq(availabilityRules.vendorId, vendor.id));
      const blocks = await tx
        .select({ startsAt: availabilityBlocks.startsAt, endsAt: availabilityBlocks.endsAt })
        .from(availabilityBlocks)
        .where(and(eq(availabilityBlocks.vendorId, vendor.id), lt(availabilityBlocks.startsAt, endsAt), gt(availabilityBlocks.endsAt, startsAt)));
      const taken = await tx
        .select({ startsAt: bookings.startsAt, endsAt: bookings.endsAt })
        .from(bookings)
        .where(
          and(
            eq(bookings.vendorId, vendor.id),
            or(eq(bookings.status, "confirmed"), and(eq(bookings.status, "held"), gt(bookings.heldUntil, now))),
            lt(bookings.startsAt, endsAt),
            gt(bookings.endsAt, startsAt)
          )
        );
      const free = openSlots({ date, rules, busy: [...blocks, ...taken], durationMinutes: service.durationMinutes, noticeMinutes: vendor.bookingNoticeMinutes, now });
      if (!free.some((s) => s.getTime() === startsAt.getTime())) throw new Error("SLOT_TAKEN");

      const customerId = await ensureCustomer(tx, vendor.id, profile);
      const [created] = await tx
        .insert(bookings)
        .values({
          number,
          clientKey: data.clientKey,
          vendorId: vendor.id,
          customerId,
          userId: user.id,
          serviceId: service.id,
          startsAt,
          endsAt,
          mode: data.mode,
          address: data.mode === "home" ? addressLine(profile) : null,
          pricePaise: service.pricePaise,
          paymentMode: data.paymentMode,
          paymentStatus: "unpaid",
          notes: data.notes || null,
          status: online ? "held" : "confirmed",
          confirmedAt: online ? null : now,
          heldUntil: online ? new Date(now.getTime() + HOLD_MINUTES * 60_000) : null,
        })
        .returning({ id: bookings.id });
      return created!.id;
    });

    revalidateProvider(vendor.slug);
    revalidatePath("/app/bookings");
    // Online bookings are announced once payment settles (payments/settle.ts).
    if (!online) {
      notifyAfter([user.id], { kind: "customer.booking.confirmed", number, serviceName: service.name, vendorName: vendor.name, startsAt });
      notifyVendorAfter(vendor.id, { kind: "vendor.booking.new", slug: vendor.slug, number, customerName: profile.name, serviceName: service.name, startsAt });
    }
    return { ok: true as const, bookingId };
  } catch (err) {
    if (err instanceof Error && err.message === "SLOT_TAKEN") return fail("That time was just taken. Pick another slot.");
    if (err instanceof Error && err.message === "PHONE_LINKED_ELSEWHERE") return fail("Your phone number is linked to another account with this provider.");
    return fail("Could not book. Please try again.");
  }
}

/**
 * Household cancels before the session starts. Before the provider's cutoff a
 * paid session is refunded in full; inside it the late-cancel charge applies.
 */
export async function cancelMyBooking(input: unknown) {
  const parsed = bookingIdSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid booking");
  const user = await requireUser();
  const res = await cancelSession({ kind: "booking", id: parsed.data.bookingId, scope: { actor: "household", userId: user.id }, reason: "Cancelled by you" });
  if (!res.ok) return fail(res.error === "Booking not found." ? "Booking not found" : res.error);
  if (res.already) return fail("This session can't be cancelled");

  const db = getDb();
  const [row] = await db
    .select({ booking: bookings, slug: vendors.slug, serviceName: services.name })
    .from(bookings)
    .innerJoin(vendors, eq(bookings.vendorId, vendors.id))
    .leftJoin(services, eq(bookings.serviceId, services.id))
    .where(eq(bookings.id, parsed.data.bookingId))
    .limit(1);
  revalidatePath("/app/bookings");
  revalidatePath(`/app/bookings/${parsed.data.bookingId}`);
  if (row) {
    revalidateProvider(row.slug);
    if (res.wasConfirmed) {
      notifyVendorAfter(row.booking.vendorId, {
        kind: "vendor.booking.cancelled",
        slug: row.slug,
        number: row.booking.number,
        customerName: "A client",
        serviceName: row.serviceName ?? "Session",
        startsAt: row.booking.startsAt,
      });
    }
  }
  return { ok: true as const, late: res.late, refundPaise: res.refundPaise, chargedPaise: res.chargedPaise };
}

/**
 * Provider closes a session: done or no-show post the earning for a session
 * paid online (on hold, see docs/CLASS_PAYMENTS_AND_PAYOUTS.md); cancel refunds it.
 */
export async function markBooking(input: unknown) {
  const parsed = markBookingSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const access = await requireVendorAccess(parsed.data.slug, ["owner", "staff"]);
  const scope = { actor: "provider" as const, vendorId: access.vendorId, userId: access.user.id };
  const { outcome, bookingId } = parsed.data;

  const res =
    outcome === "cancelled"
      ? await cancelSession({ kind: "booking", id: bookingId, scope, reason: parsed.data.reason || "Cancelled by the provider" })
      : await closeSession({ kind: "booking", id: bookingId, scope, outcome: outcome === "done" ? "attended" : "no_show", cashCollected: parsed.data.cashCollected });
  if (!res.ok) return fail(res.error === "Booking not found." ? "This session is already closed" : res.error);
  if ("already" in res && res.already) return fail("This session is already closed");

  revalidateProvider(parsed.data.slug);
  revalidatePath(`/merchant-panel/${parsed.data.slug}/earnings`);
  revalidatePath(`/app/bookings/${bookingId}`);
  if (outcome === "cancelled") {
    const db = getDb();
    const [row] = await db
      .select({ userId: bookings.userId, startsAt: bookings.startsAt, serviceName: services.name })
      .from(bookings)
      .leftJoin(services, eq(bookings.serviceId, services.id))
      .where(eq(bookings.id, bookingId))
      .limit(1);
    if (row) {
      notifyAfter([row.userId], {
        kind: "customer.booking.cancelled",
        serviceName: row.serviceName ?? "Your session",
        vendorName: access.vendor.name,
        startsAt: row.startsAt,
        reason: parsed.data.reason,
      });
    }
  }
  return { ok: true as const };
}

/** The provider received the fee for a pay-at-session booking that was closed as "payment due". */
export async function collectBookingCash(input: unknown) {
  const parsed = collectCashSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const access = await requireVendorAccess(parsed.data.slug, ["owner", "staff"]);
  const res = await collectCash({ kind: "booking", id: parsed.data.bookingId, scope: { actor: "provider", vendorId: access.vendorId, userId: access.user.id } });
  if (!res.ok) return fail(res.error);
  revalidateProvider(parsed.data.slug);
  revalidatePath(`/merchant-panel/${parsed.data.slug}/earnings`);
  revalidatePath(`/app/bookings/${parsed.data.bookingId}`);
  return { ok: true as const };
}

export async function saveAvailability(input: unknown) {
  const parsed = availabilitySchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid hours");
  const rules = parsed.data.rules;
  if (rules.some((r) => !isValidRule(r))) return fail("Each window must end after it starts");
  if (rulesOverlap(rules)) return fail("Two windows overlap on the same day");
  const access = await requireVendorAccess(parsed.data.slug, ["owner", "staff"]);
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(availabilityRules).where(eq(availabilityRules.vendorId, access.vendorId));
    if (rules.length) await tx.insert(availabilityRules).values(rules.map((r) => ({ ...r, vendorId: access.vendorId })));
  });
  revalidateProvider(parsed.data.slug);
  return { ok: true as const };
}

export async function addTimeOff(input: unknown) {
  const parsed = timeOffSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid dates");
  const startsAt = new Date(parsed.data.startsAt);
  const endsAt = new Date(parsed.data.endsAt);
  if (!(startsAt < endsAt)) return fail("Time off must end after it starts");
  const access = await requireVendorAccess(parsed.data.slug, ["owner", "staff"]);
  const db = getDb();
  await db.insert(availabilityBlocks).values({ vendorId: access.vendorId, startsAt, endsAt, reason: parsed.data.reason || null });
  revalidateProvider(parsed.data.slug);
  return { ok: true as const };
}

export async function removeTimeOff(input: unknown) {
  const parsed = removeTimeOffSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const access = await requireVendorAccess(parsed.data.slug, ["owner", "staff"]);
  const db = getDb();
  await db.delete(availabilityBlocks).where(and(eq(availabilityBlocks.id, parsed.data.id), eq(availabilityBlocks.vendorId, access.vendorId)));
  revalidateProvider(parsed.data.slug);
  return { ok: true as const };
}

export async function saveBookingRules(input: unknown) {
  const parsed = bookingRulesSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid settings");
  const access = await requireVendorAccess(parsed.data.slug, ["owner"]);
  const db = getDb();
  await db
    .update(vendors)
    .set({ bookingNoticeMinutes: parsed.data.noticeMinutes, cancelCutoffHours: parsed.data.cancelCutoffHours, updatedAt: new Date() })
    .where(eq(vendors.id, access.vendorId));
  revalidateProvider(parsed.data.slug);
  return { ok: true as const };
}

/** Create or edit a service. Only booking categories (trainers, physio…) are allowed here. */
export async function saveService(input: unknown) {
  const parsed = saveServiceSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid service");
  const { slug, id, ...data } = parsed.data;
  const access = await requireVendorAccess(slug, ["owner"]);
  const type = toVendorType(access.vendor.vendorType, access.vendor.businessType);
  if (!canUseModule(type, "services")) return fail(canUseModule(type, "kids") ? "Add classes from the Classes & workshops page" : "Only booking providers have services");
  if (!allowedCategoryIds(type, access.vendor.categoryId).includes(data.categoryId)) return fail("You can only add services in your own category");
  const db = getDb();
  const [category] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, data.categoryId), eq(categories.fulfilment, "booking"), eq(categories.isActive, true)))
    .limit(1);
  if (!category) return fail("Pick a valid category");

  const values = {
    categoryId: data.categoryId,
    name: data.name,
    description: data.description || null,
    imageUrl: data.imageUrl || null,
    durationMinutes: data.durationMinutes,
    pricePaise: rupeesToPaise(data.priceRupees),
    modes: Array.from(new Set(data.modes)),
    isActive: data.isActive,
    updatedAt: new Date(),
  };
  if (id) {
    const [updated] = await db
      .update(services)
      .set(values)
      .where(and(eq(services.id, id), eq(services.vendorId, access.vendorId), isNull(services.archivedAt)))
      .returning({ id: services.id });
    if (!updated) return fail("Service not found");
  } else {
    // The service and its type-specific detail row are created together or not at all.
    await db.transaction(async (tx) => {
      const [created] = await tx.insert(services).values({ ...values, vendorId: access.vendorId }).returning({ id: services.id });
      if (created && hasItemTable(type)) await provisionItemDetails(tx, access.vendorId, type, created.id);
    });
  }
  revalidateProvider(slug);
  return { ok: true as const };
}

/** Removes a service from the profile. Past bookings keep pointing at it, so it is archived. */
export async function archiveService(input: unknown) {
  const parsed = serviceIdSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const access = await requireVendorAccess(parsed.data.slug, ["owner"]);
  const db = getDb();
  await db
    .update(services)
    .set({ archivedAt: new Date(), isActive: false, updatedAt: new Date() })
    .where(and(eq(services.id, parsed.data.id), eq(services.vendorId, access.vendorId)));
  revalidateProvider(parsed.data.slug);
  return { ok: true as const };
}
