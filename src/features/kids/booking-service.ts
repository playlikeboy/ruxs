import "server-only";
import { and, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  availabilityBlocks,
  availabilityRules,
  kidsChildren,
  kidsProviderProfiles,
  kidsServiceBookings,
  kidsServices,
  vendors,
} from "@/db/schema";
import {
  calculateAge,
  isAgeEligible,
  isClassEligible,
} from "@/core/kids/age-eligibility";
import {
  calculateKidsBookingTotal,
  generateKidsBookingNumber,
  validateBookingWindow,
} from "@/core/kids/booking-rules";
import { KIDS_AWAITING_PROVIDER } from "@/core/kids/booking-status";
import { cancelSession, closeSession, collectCash, respondToRequest } from "@/features/bookings/session-service";
import { openSlots } from "@/core/booking";
import { todayIST } from "@/core/time";

export interface CreateBookingInput {
  guardianUserId: string;
  childId: string;
  serviceId: string;
  startsAt: Date;
  deliveryMode: "home" | "studio" | "online";
  address?: string;
  includeMaterials?: boolean;
  paymentMode: "online" | "pay_at_session";
  clientKey: string;
}

export async function createKidsBooking(input: CreateBookingInput) {
  // Online checkout is not wired to kids bookings yet; never confirm money we did not take.
  if (input.paymentMode !== "pay_at_session") {
    return { ok: false as const, error: "Online payment is not available for kids sessions yet. Choose pay at session." };
  }
  // A home visit needs somewhere to go; the form requires it, so enforce it here too.
  const address = input.deliveryMode === "home" ? input.address?.trim() : undefined;
  if (input.deliveryMode === "home" && !address) {
    return { ok: false as const, error: "Add your home address for a home visit." };
  }
  const db = getDb();

  // 1. Check idempotency first
  const [existing] = await db
    .select({
      id: kidsServiceBookings.id,
      number: kidsServiceBookings.number,
      guardianUserId: kidsServiceBookings.guardianUserId,
    })
    .from(kidsServiceBookings)
    .where(eq(kidsServiceBookings.clientKey, input.clientKey))
    .limit(1);

  if (existing) {
    if (existing.guardianUserId === input.guardianUserId) {
      return { ok: true as const, bookingId: existing.id, number: existing.number };
    }
    return { ok: false as const, error: "Invalid booking request key." };
  }

  // 2. Validate child belongs to this guardian
  const [child] = await db
    .select()
    .from(kidsChildren)
    .where(and(eq(kidsChildren.id, input.childId), eq(kidsChildren.guardianUserId, input.guardianUserId)))
    .limit(1);

  if (!child) {
    return { ok: false as const, error: "Child profile not found or does not belong to you." };
  }

  // 3. Validate service and vendor
  const [row] = await db
    .select({
      service: kidsServices,
      vendor: vendors,
    })
    .from(kidsServices)
    .innerJoin(vendors, eq(kidsServices.vendorId, vendors.id))
    .innerJoin(kidsProviderProfiles, eq(kidsProviderProfiles.vendorId, vendors.id))
    .where(
      and(
        eq(kidsServices.id, input.serviceId),
        eq(kidsServices.isActive, true),
        isNull(kidsServices.archivedAt),
        eq(vendors.status, "active"),
        eq(kidsProviderProfiles.verificationStatus, "approved"),
        eq(kidsProviderProfiles.safetyReviewStatus, "passed")
      )
    )
    .limit(1);

  if (!row) {
    return { ok: false as const, error: "Selected service is no longer available." };
  }

  const { service, vendor } = row;

  if (!vendor.acceptingOrders) {
    return { ok: false as const, error: `${vendor.name} is currently not accepting new bookings.` };
  }

  if (!service.deliveryModes.includes(input.deliveryMode)) {
    return { ok: false as const, error: `This activity does not support ${input.deliveryMode} delivery.` };
  }

  // 4. Validate age and class eligibility
  const childAge = calculateAge(child.birthDate || child.birthYear);
  if (childAge > 0 && !isAgeEligible(childAge, service.minAge, service.maxAge)) {
    return {
      ok: false as const,
      error: `Child must be between ${service.minAge} and ${service.maxAge} years old for this activity.`,
    };
  }

  if (child.schoolClass && service.suitableClasses.length > 0) {
    if (!isClassEligible(child.schoolClass, service.suitableClasses)) {
      return {
        ok: false as const,
        error: `Activity is intended for ${service.suitableClasses.join(", ")}.`,
      };
    }
  }

  // 5. Validate timing and duration
  const windowCheck = validateBookingWindow(input.startsAt, service.durationMinutes, vendor.bookingNoticeMinutes);
  if (!windowCheck.valid) {
    return { ok: false as const, error: windowCheck.reason || "Invalid session time." };
  }

  const endsAt = new Date(input.startsAt.getTime() + service.durationMinutes * 60_000);

  // 6. Calculate price & material fee
  let materialFeePaise = 0;
  if (service.materialFeePolicy === "required") {
    materialFeePaise = service.materialFeePaise;
  } else if (service.materialFeePolicy === "extra" && input.includeMaterials) {
    materialFeePaise = service.materialFeePaise;
  }

  const pricing = calculateKidsBookingTotal(service.pricePaise, materialFeePaise, service.materialFeePolicy);
  const now = new Date();
  // IST date: a booking made at 00:30 IST must not carry yesterday's (UTC) date.
  const number = generateKidsBookingNumber(todayIST(now));

  // 7. Transactional slot locking & reservation
  try {
    const result = await db.transaction(async (tx) => {
      // Advisory lock per vendor to prevent double booking the exact slot
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${vendor.id}))`);

      // Check for overlapping active bookings with this vendor
      const [overlap] = await tx
        .select({ id: kidsServiceBookings.id })
        .from(kidsServiceBookings)
        .where(
          and(
            eq(kidsServiceBookings.vendorId, vendor.id),
            inArray(kidsServiceBookings.bookingStatus, ["held", "confirmed"]),
            or(
              and(lte(kidsServiceBookings.startsAt, input.startsAt), gt(kidsServiceBookings.endsAt, input.startsAt)),
              and(lt(kidsServiceBookings.startsAt, endsAt), gte(kidsServiceBookings.endsAt, endsAt)),
              and(gte(kidsServiceBookings.startsAt, input.startsAt), lte(kidsServiceBookings.endsAt, endsAt))
            )
          )
        )
        .limit(1);

      if (overlap) {
        throw new Error("This timeslot was just taken by another parent. Please choose another time.");
      }

      // The start must be one the teacher offers: inside their hours and outside time off.
      // One connection per transaction: run these in turn (pg queues overlapping queries on one client and pg@9 drops that).
      const rules = await tx.select().from(availabilityRules).where(eq(availabilityRules.vendorId, vendor.id));
      const blocks = await tx
        .select({ startsAt: availabilityBlocks.startsAt, endsAt: availabilityBlocks.endsAt })
        .from(availabilityBlocks)
        .where(and(eq(availabilityBlocks.vendorId, vendor.id), lt(availabilityBlocks.startsAt, endsAt), gt(availabilityBlocks.endsAt, input.startsAt)));
      const free = openSlots({ date: todayIST(input.startsAt), rules, busy: blocks, durationMinutes: service.durationMinutes, noticeMinutes: vendor.bookingNoticeMinutes, now });
      if (!free.some((s) => s.getTime() === input.startsAt.getTime())) {
        throw new Error("The teacher is not available at that time. Please choose another time.");
      }

      const [newBooking] = await tx
        .insert(kidsServiceBookings)
        .values({
          number,
          clientKey: input.clientKey,
          serviceId: service.id,
          vendorId: vendor.id,
          guardianUserId: input.guardianUserId,
          childId: child.id,
          startsAt: input.startsAt,
          endsAt,
          deliveryMode: input.deliveryMode,
          address: address || null,
          priceSnapshotPaise: pricing.servicePaise,
          materialFeeSnapshotPaise: pricing.materialPaise,
          paymentStatus: "unpaid",
          // The provider accepts or declines from the merchant panel.
          bookingStatus: KIDS_AWAITING_PROVIDER,
          heldUntil: null,
        })
        .returning({ id: kidsServiceBookings.id, number: kidsServiceBookings.number });

      return newBooking;
    });

    return { ok: true as const, bookingId: result!.id, number: result!.number };
  } catch (err: unknown) {
    // A concurrent double submit with the same clientKey: return the booking that won.
    const [dupe] = await db
      .select({ id: kidsServiceBookings.id, number: kidsServiceBookings.number, guardianUserId: kidsServiceBookings.guardianUserId })
      .from(kidsServiceBookings)
      .where(eq(kidsServiceBookings.clientKey, input.clientKey))
      .limit(1);
    if (dupe?.guardianUserId === input.guardianUserId) return { ok: true as const, bookingId: dupe.id, number: dupe.number };
    if (err instanceof Error && (err.message.includes("timeslot was just taken") || err.message.includes("teacher is not available"))) return { ok: false as const, error: err.message };
    return { ok: false as const, error: "This time is no longer available. Please choose another slot." };
  }
}

export async function cancelKidsBooking(input: { bookingId: string; guardianUserId: string; reason?: string }) {
  const res = await cancelSession({
    kind: "kids_booking",
    id: input.bookingId,
    scope: { actor: "household", userId: input.guardianUserId },
    reason: input.reason || "Cancelled by guardian",
  });
  if (!res.ok) {
    // One wording for anything the guardian cannot do any more.
    return { ok: false as const, error: res.error === "Booking not found." ? "Booking not found or unauthorized." : res.error.startsWith("This booking just") ? res.error : "This session can no longer be cancelled." };
  }
  if (res.already) return { ok: true as const, message: "Booking was already cancelled." };
  return {
    ok: true as const,
    /** False when the cancel came inside the provider's cutoff: the late-cancel charge applied. */
    refundEligible: !res.late,
    refundPaise: res.refundPaise,
    chargedPaise: res.chargedPaise,
  };
}

type ProviderDecision = "accept" | "decline";
type ProviderOutcome = "completed" | "no_show" | "cancelled" | "collect_cash";

/**
 * Provider-side transitions. `vendorId` must come from requireVendorAccess().
 * `cashCollected: false` on "completed" leaves a pay-at-session class as "payment due".
 */
export async function transitionKidsBookingForProvider(input: {
  vendorId: string;
  bookingId: string;
  action: ProviderDecision | ProviderOutcome;
  reason?: string;
  cashCollected?: boolean;
  /** The signed-in member doing it, for the ledger's created_by. */
  userId?: string;
}) {
  const scope = { actor: "provider" as const, vendorId: input.vendorId, userId: input.userId ?? "provider" };
  const id = input.bookingId;
  const res =
    input.action === "accept" || input.action === "decline"
      ? await respondToRequest({ id, scope, decision: input.action, reason: input.reason })
      : input.action === "cancelled"
        ? await cancelSession({ kind: "kids_booking", id, scope, reason: input.reason })
        : input.action === "collect_cash"
          ? await collectCash({ kind: "kids_booking", id, scope })
          : await closeSession({ kind: "kids_booking", id, scope, outcome: input.action === "completed" ? "attended" : "no_show", cashCollected: input.cashCollected });
  if (!res.ok) return { ok: false as const, error: res.error };
  if ("already" in res && res.already) return { ok: false as const, error: "This booking has already changed. Refresh and try again." };
  return { ok: true as const };
}
