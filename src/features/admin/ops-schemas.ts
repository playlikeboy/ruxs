import { z } from "zod";

const id = z.string().trim().min(1).max(64);

/** An admin moves an app order. Cancelling needs a reason; forward moves don't. */
export const adminMoveOrderSchema = z
  .object({
    orderId: id,
    to: z.enum(["accepted", "out_for_delivery", "delivered", "cancelled"]),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.to !== "cancelled" || (v.reason ?? "").length >= 5, { message: "Give a reason of at least 5 characters", path: ["reason"] });

export const adminTicketSchema = z.object({
  ticketId: id,
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  /** Household-visible reply. */
  resolution: z.string().trim().max(1000).optional(),
  /** Appended to the internal history; never shown to households or stores. */
  note: z.string().trim().max(500).optional(),
  /** A platform admin's id, or "" to unassign. */
  assigneeId: z.string().trim().max(64).optional(),
});

export const adminHouseholdNoteSchema = z.object({
  userId: id,
  note: z.string().trim().min(3, "Write a note of at least 3 characters").max(500),
});

export const adminKidsReviewSchema = z
  .object({
    reviewId: id,
    status: z.enum(["published", "hidden"]),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.status !== "hidden" || (v.reason ?? "").length >= 5, { message: "Give a reason of at least 5 characters", path: ["reason"] });

export const adminKidsListingSchema = z
  .object({
    kind: z.enum(["service", "workshop"]),
    id,
    live: z.boolean(),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.live || (v.reason ?? "").length >= 5, { message: "Give a reason of at least 5 characters", path: ["reason"] });

/** Vetting a kids provider. Anything that takes a provider away from parents needs a written reason. */
export const adminVetProviderSchema = z
  .object({
    vendorId: id,
    status: z.enum(["approved", "rejected", "suspended", "pending"]),
    // No default: a missing value must never be read as a passed child-safety review.
    safetyReviewStatus: z.enum(["passed", "flagged", "pending"]),
    safetyNotes: z.string().trim().max(1000).optional(),
  })
  .refine((v) => !(v.status === "rejected" || v.status === "suspended" || v.safetyReviewStatus === "flagged") || (v.safetyNotes ?? "").length >= 5, {
    message: "Write why in the notes (at least 5 characters)",
    path: ["safetyNotes"],
  });


/** An admin cancels a session for the provider or household. Always with a reason. */
export const adminCancelBookingSchema = z.object({
  bookingId: id,
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters").max(200),
});
