import "server-only";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  kidsChildren,
  kidsProviderProfiles,
  kidsWorkshopEnrollments,
  kidsWorkshops,
  vendors,
} from "@/db/schema";
import { canEnrollInWorkshop } from "@/core/kids/workshop-capacity";
import { calculateAge, isAgeEligible, isClassEligible } from "@/core/kids/age-eligibility";
import { cancelSession, closeSession, collectCash } from "@/features/bookings/session-service";

/** A rule the guardian can act on; its message is safe to show. */
class EnrollmentRuleError extends Error {}

export interface EnrollWorkshopInput {
  guardianUserId: string;
  childId: string;
  workshopId: string;
  clientKey: string;
}

export async function enrollInWorkshop(input: EnrollWorkshopInput) {
  const db = getDb();

  // 1. Validate child belongs to guardian
  const [child] = await db
    .select()
    .from(kidsChildren)
    .where(and(eq(kidsChildren.id, input.childId), eq(kidsChildren.guardianUserId, input.guardianUserId)))
    .limit(1);

  if (!child) {
    return { ok: false as const, error: "Child profile not found." };
  }

  // 2. Validate workshop exists and is published
  const [workshop] = await db
    .select({
      workshop: kidsWorkshops,
      vendor: vendors,
    })
    .from(kidsWorkshops)
    .innerJoin(vendors, eq(kidsWorkshops.vendorId, vendors.id))
    .innerJoin(kidsProviderProfiles, eq(kidsProviderProfiles.vendorId, vendors.id))
    .where(
      and(
        eq(kidsWorkshops.id, input.workshopId),
        eq(kidsWorkshops.publicationState, "published"),
        eq(vendors.status, "active"),
        eq(kidsProviderProfiles.verificationStatus, "approved"),
        eq(kidsProviderProfiles.safetyReviewStatus, "passed")
      )
    )
    .limit(1);

  if (!workshop) {
    return { ok: false as const, error: "Workshop is not available." };
  }

  const { workshop: ws } = workshop;

  // 3. Validate age & class
  const childAge = calculateAge(child.birthDate || child.birthYear);
  if (childAge > 0 && !isAgeEligible(childAge, ws.minAge, ws.maxAge)) {
    return {
      ok: false as const,
      error: `Child must be between ${ws.minAge} and ${ws.maxAge} years old for this workshop.`,
    };
  }

  if (child.schoolClass && ws.eligibleClasses.length > 0) {
    if (!isClassEligible(child.schoolClass, ws.eligibleClasses)) {
      return {
        ok: false as const,
        error: `Workshop is open to: ${ws.eligibleClasses.join(", ")}.`,
      };
    }
  }

  // 4. Concurrency-safe capacity check and atomic enrollment
  try {
    const result = await db.transaction(async (tx) => {
      // Transaction-level advisory lock per workshop to prevent concurrent overbooking
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${ws.id}))`);

      // Check if child already enrolled
      const [alreadyEnrolled] = await tx
        .select({ id: kidsWorkshopEnrollments.id, status: kidsWorkshopEnrollments.status })
        .from(kidsWorkshopEnrollments)
        .where(
          and(
            eq(kidsWorkshopEnrollments.workshopId, ws.id),
            eq(kidsWorkshopEnrollments.childId, child.id),
            inArray(kidsWorkshopEnrollments.status, ["pending", "confirmed"])
          )
        )
        .limit(1);

      if (alreadyEnrolled) {
        throw new EnrollmentRuleError("This child is already enrolled in this workshop.");
      }

      // Count existing active enrollments
      const [enrolledCountRow] = await tx
        .select({ count: count() })
        .from(kidsWorkshopEnrollments)
        .where(
          and(
            eq(kidsWorkshopEnrollments.workshopId, ws.id),
            inArray(kidsWorkshopEnrollments.status, ["pending", "confirmed"])
          )
        );

      const enrolledCount = Number(enrolledCountRow?.count ?? 0);
      const enrollmentCheck = canEnrollInWorkshop(ws.capacity, enrolledCount, ws.enrollmentDeadline);

      if (!enrollmentCheck.canEnroll) {
        throw new EnrollmentRuleError(enrollmentCheck.reason || "Workshop is full or registration is closed.");
      }

      const [enrollment] = await tx
        .insert(kidsWorkshopEnrollments)
        .values({
          workshopId: ws.id,
          childId: child.id,
          guardianUserId: input.guardianUserId,
          // Seat is reserved; workshops are paid at the venue (no online checkout yet).
          status: "confirmed",
          priceSnapshotPaise: ws.pricePaise,
          paymentStatus: "unpaid",
        })
        .returning({ id: kidsWorkshopEnrollments.id });

      return enrollment;
    });

    return { ok: true as const, enrollmentId: result!.id };
  } catch (err: unknown) {
    if (err instanceof EnrollmentRuleError) return { ok: false as const, error: err.message };
    // Never surface raw database errors to the guardian.
    console.error("enrollInWorkshop failed", err);
    return { ok: false as const, error: "Could not reserve the seat. Please try again." };
  }
}

export async function cancelWorkshopEnrollment(input: {
  enrollmentId: string;
  guardianUserId: string;
  reason?: string;
}) {
  const res = await cancelSession({
    kind: "kids_enrollment",
    id: input.enrollmentId,
    scope: { actor: "household", userId: input.guardianUserId },
    reason: input.reason || "Cancelled by guardian",
  });
  if (!res.ok) {
    if (res.error === "Booking not found.") return { ok: false as const, error: "Enrollment not found." };
    // Once the workshop has started the seat was used; it can no longer be cancelled.
    if (res.error.includes("already started")) return { ok: false as const, error: "This workshop has already started, so the seat can't be cancelled." };
    return { ok: false as const, error: res.error.startsWith("This booking just") ? "This enrollment just changed. Refresh and try again." : "This seat can no longer be cancelled." };
  }
  if (res.already) return { ok: true as const, message: "Already cancelled." };
  return { ok: true as const, refundPaise: res.refundPaise, chargedPaise: res.chargedPaise, late: res.late };
}

/**
 * Provider marks a seat attended or absent, from the workshop's first day on.
 * `vendorId` must come from requireVendorAccess().
 */
export async function markWorkshopAttendance(input: { vendorId: string; userId: string; enrollmentId: string; attendance: "attended" | "absent"; cashCollected?: boolean }) {
  const res = await closeSession({
    kind: "kids_enrollment",
    id: input.enrollmentId,
    scope: { actor: "provider", vendorId: input.vendorId, userId: input.userId },
    outcome: input.attendance === "attended" ? "attended" : "no_show",
    cashCollected: input.cashCollected,
  });
  if (!res.ok) return { ok: false as const, error: res.error === "Booking not found." ? "Enrollment not found." : res.error.replace("a session", "attendance").replace("This session", "This seat") };
  return { ok: true as const };
}

/** The provider took the fee for an attended seat that was left "due". */
export async function collectWorkshopCash(input: { vendorId: string; userId: string; enrollmentId: string }) {
  const res = await collectCash({ kind: "kids_enrollment", id: input.enrollmentId, scope: { actor: "provider", vendorId: input.vendorId, userId: input.userId } });
  return res.ok ? { ok: true as const } : { ok: false as const, error: res.error };
}
