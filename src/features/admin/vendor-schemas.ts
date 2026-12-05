import { z } from "zod";
import { vendorDetailsSchema } from "./schemas";

const vendorId = z.string().min(1).max(64);

const reason = z.string().trim().min(3, "Give a reason (at least 3 characters)").max(500, "Keep the reason under 500 characters");

/** Uploaded media is an https link or a same-site path; never javascript:, data: or "//host". */
const safeMediaUrl = z
  .string()
  .trim()
  .max(2000, "URL is too long")
  .refine((v) => v === "" || (v.startsWith("/") && !v.startsWith("//")) || /^https:\/\/[^\s]+$/i.test(v), "Use an https:// link");

/** Every vendor column an admin may edit. Slug and vendor type stay fixed: URLs, logins and type tables hang off them. */
export const saveVendorDetailsSchema = vendorDetailsSchema.extend({
  vendorId,
  plan: z.enum(["free", "starter", "pro"]),
  acceptingOrders: z.boolean(),
  categoryId: z.string().regex(/^[a-z0-9_-]+$/, "Pick a category").max(40),
  gstPercent: z.number().min(0, "GST can't be negative").max(28, "GST is at most 28%"),
  pricesIncludeGst: z.boolean(),
  discountPercent: z.number().min(0, "Discount can't be negative").max(90, "Discount is at most 90%"),
  bookingNoticeMinutes: z.number().int("Use whole minutes").min(0).max(10080, "Notice is at most 7 days"),
  cancelCutoffHours: z.number().int("Use whole hours").min(0).max(168, "Cut-off is at most 7 days"),
  coverUrl: safeMediaUrl,
});

export const vendorStatusChangeSchema = z
  .object({
    vendorId,
    status: z.enum(["pending", "active", "suspended"]),
    reason: z.string().trim().max(500, "Keep the reason under 500 characters").optional(),
  })
  .refine((d) => d.status === "active" || (d.reason ?? "").length >= 3, { message: "Give a reason (at least 3 characters)", path: ["reason"] });

export const bulkVendorStatusChangeSchema = z
  .object({
    vendorIds: z.array(vendorId).min(1, "Select at least one store").max(100, "Select at most 100 stores"),
    status: z.enum(["active", "suspended"]),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.status === "active" || (d.reason ?? "").length >= 3, { message: "Give a reason (at least 3 characters)", path: ["reason"] });

/** Deleting needs the store's exact name typed back, checked again on the server. */
export const deleteVendorSchema = z.object({
  vendorId,
  confirmName: z.string().trim().min(1, "Type the store name to confirm").max(120),
  reason: reason.optional(),
});

/** Bulk delete needs the word DELETE typed back. */
export const bulkDeleteVendorsSchema = z.object({
  vendorIds: z.array(vendorId).min(1, "Select at least one store").max(100, "Select at most 100 stores"),
  confirm: z.literal("DELETE", { error: "Type DELETE to confirm" }),
});

export const vendorNoteSchema = z.object({
  vendorId,
  note: z.string().trim().min(2, "Write a note first").max(1000, "Keep notes under 1000 characters"),
});

const role = z.enum(["owner", "staff", "driver"]);

export const addMemberSchema = z.object({
  vendorId,
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(160),
  role,
});

export const memberRoleSchema = z.object({ vendorId, userId: z.string().min(1).max(100), role });

export const removeMemberSchema = z.object({ vendorId, userId: z.string().min(1).max(100) });

export const cancelInviteSchema = z.object({ vendorId, inviteId: z.string().min(1).max(64) });

export const transferOwnershipSchema = z.object({
  vendorId,
  userId: z.string().min(1).max(100),
  confirmName: z.string().trim().min(1, "Type the store name to confirm").max(120),
});

export const catalogueKind = z.enum(["product", "service", "kids_service", "kids_workshop"]);

export const catalogueItemSchema = z.object({
  vendorId,
  kind: catalogueKind,
  itemId: z.string().min(1).max(64),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  priceRupees: z.number({ error: "Enter a price" }).min(0, "Price can't be negative").max(500000, "Price is too large"),
  live: z.boolean(),
});

export const catalogueArchiveSchema = z.object({
  vendorId,
  kind: catalogueKind,
  itemId: z.string().min(1).max(64),
  archived: z.boolean(),
});

export const adminTypeProfileSchema = z.object({ vendorId, values: z.record(z.string(), z.unknown()) });

export const newVendorCheckSchema = z.object({
  slug: z.string().trim().max(60),
  name: z.string().trim().max(120),
  area: z.string().trim().max(120),
  phone: z.string().trim().max(30),
});

/** True when what was typed is the store's name, ignoring case and outer spaces. */
export function nameMatches(typed: string, name: string): boolean {
  return typed.trim().toLowerCase() === name.trim().toLowerCase();
}
