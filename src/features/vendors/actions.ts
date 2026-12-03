"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { vendors, vendorInvites, vendorMembers } from "@/db/schema";
import { requireVendorAccess } from "@/lib/auth/session";
import { cancelInviteSchema, inviteStaffSchema, removeMemberSchema, storefrontSchema } from "./schemas";
import { rupeesToPaise } from "@/core/money";

export async function inviteStaff(input: unknown) {
  const parsed = inviteStaffSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const { slug, email, role } = parsed.data;
  const access = await requireVendorAccess(slug, ["owner"]);
  const db = getDb();
  const normalizedEmail = email.toLowerCase().trim();

  try {
    await db
      .insert(vendorInvites)
      .values({
        vendorId: access.vendorId,
        email: normalizedEmail,
        role,
        createdBy: access.user.id,
      })
      // Re-inviting a pending email updates its role instead of silently keeping the old one.
      .onConflictDoUpdate({
        target: [vendorInvites.vendorId, vendorInvites.email],
        set: { role, createdBy: access.user.id },
        setWhere: isNull(vendorInvites.acceptedAt),
      });

    revalidatePath(`/merchant-panel/${slug}/settings`);
    return { ok: true as const };
  } catch (err) {
    // Never echo database errors to the browser.
    console.error("inviteStaff failed", err);
    return { ok: false as const, error: "Could not send the invite. Try again." };
  }
}

/** Withdraw an invite nobody has used yet. */
export async function cancelInvite(input: unknown) {
  const parsed = cancelInviteSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid input" };
  const { slug, inviteId } = parsed.data;
  const access = await requireVendorAccess(slug, ["owner"]);
  const db = getDb();
  try {
    const gone = await db
      .delete(vendorInvites)
      .where(and(eq(vendorInvites.id, inviteId), eq(vendorInvites.vendorId, access.vendorId), isNull(vendorInvites.acceptedAt)))
      .returning({ id: vendorInvites.id });
    if (gone.length === 0) return { ok: false as const, error: "That invite was already used or withdrawn." };
    revalidatePath(`/merchant-panel/${slug}/settings`);
    return { ok: true as const };
  } catch (err) {
    console.error("cancelInvite failed", err);
    return { ok: false as const, error: "Could not withdraw the invite. Try again." };
  }
}

/** Take panel access away from a staff member or rider. Owners are never removed here. */
export async function removeTeamMember(input: unknown) {
  const parsed = removeMemberSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid input" };
  const { slug, userId } = parsed.data;
  const access = await requireVendorAccess(slug, ["owner"]);
  if (userId === access.user.id) return { ok: false as const, error: "You can't remove yourself." };
  const db = getDb();
  try {
    const gone = await db
      .delete(vendorMembers)
      .where(and(eq(vendorMembers.vendorId, access.vendorId), eq(vendorMembers.userId, userId), ne(vendorMembers.role, "owner")))
      .returning({ userId: vendorMembers.userId });
    if (gone.length === 0) return { ok: false as const, error: "That person is not on your team, or is an owner." };
    // Drop their used invite too, so the owner can invite the same email again later.
    await db.delete(vendorInvites).where(and(eq(vendorInvites.vendorId, access.vendorId), eq(vendorInvites.acceptedUserId, userId)));
    revalidatePath(`/merchant-panel/${slug}/settings`);
    return { ok: true as const };
  } catch (err) {
    console.error("removeTeamMember failed", err);
    return { ok: false as const, error: "Could not remove them. Try again." };
  }
}

export async function saveStorefront(input: unknown) {
  const parsed = storefrontSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { slug, ...data } = parsed.data;
  const access = await requireVendorAccess(slug, ["owner"]);
  const db = getDb();

  await db
    .update(vendors)
    .set({
      name: data.name,
      phone: data.phone,
      upiVpa: data.upiVpa,
      area: data.area,
      city: data.city,
      mapsUrl: data.mapsUrl || null,
      description: data.description || null,
      coverUrl: data.coverUrl || null,
      latitude: data.latitude,
      longitude: data.longitude,
      serviceRadiusKm: data.serviceRadiusKm,
      deliveryFeePaise: rupeesToPaise(data.deliveryFeeRupees),
      minOrderPaise: rupeesToPaise(data.minOrderRupees),
      acceptingOrders: data.acceptingOrders,
      gstBps: data.gstBps,
      pricesIncludeGst: data.pricesIncludeGst,
      discountBps: Math.round(data.discountPercent * 100),
      updatedAt: new Date(),
    })
    .where(eq(vendors.id, access.vendorId));

  revalidatePath(`/merchant-panel/${slug}`, "layout");
  revalidatePath("/app", "layout");
  revalidatePath("/admin", "layout");
  return { ok: true as const };
}
