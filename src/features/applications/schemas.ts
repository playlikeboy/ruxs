import { z } from "zod";

/** Accepts 98765 43210, 09876543210, 91 98765 43210 or +91 98765 43210 and stores +919876543210. */
const indianMobile = z
  .string()
  .trim()
  // "91 98765 43210" (country code typed without +) is common too.
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^0/, "").replace(/^91(?=[6-9]\d{9}$)/, "").replace(/^(?!\+91)/, "+91"))
  .pipe(z.string().regex(/^\+91[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number"));

export const applicationSchema = z.object({
  businessName: z.string().trim().min(2, "Enter your business name").max(80),
  ownerName: z.string().trim().min(2, "Enter your name").max(60),
  phone: indianMobile,
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email or leave it empty").max(120)]).optional(),
  categoryId: z.string().regex(/^[a-z0-9_-]+$/, "Pick what you offer").max(40),
  area: z.string().trim().min(2, "Enter your area").max(60),
  city: z.string().trim().min(2, "Enter your city").max(40),
  details: z.string().trim().max(600).optional(),
  website: z.string().max(0).optional(), // honeypot: real people leave this empty
});

export const applicationUpdateSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(["new", "contacted", "rejected"]).optional(),
    adminNotes: z.string().trim().max(1000, "Keep notes under 1000 characters").optional(),
    /** Why it was rejected; required with status "rejected" and kept with the notes. */
    reason: z.string().trim().max(300, "Keep the reason under 300 characters").optional(),
  })
  .refine((d) => d.status !== "rejected" || (d.reason ?? "").length >= 3, { message: "Say why it is rejected (at least 3 characters)", path: ["reason"] })
  .refine((d) => d.status !== undefined || d.adminNotes !== undefined, { message: "Nothing to save" });

/** Moves an admin may make by hand. "approved" is only ever set by creating the store. */
export const APPLICATION_MOVES: Record<string, readonly ("new" | "contacted" | "rejected")[]> = {
  new: ["contacted", "rejected"],
  contacted: ["new", "rejected"],
  rejected: ["new", "contacted"],
  approved: [],
};

export function canMoveApplication(from: string, to: "new" | "contacted" | "rejected"): boolean {
  return (APPLICATION_MOVES[from] ?? []).includes(to);
}
