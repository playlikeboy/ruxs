"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, storeAuditLog, kidsServices, kidsWorkshops, products, services, vendorInvites, vendorMembers, vendors } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { hexclave } from "@/lib/auth/hexclave";
import { exactEmailMatch } from "@/core/merchant-login";
import { rupeesToPaise } from "@/core/money";
import { VENDOR_TYPE_INFO, isVendorType, toVendorType } from "@/core/vendor-types";
import { canAddDirectly, normalizeIndianMobile, suggestSlug } from "@/core/vendor-admin";
import { PROFILE_FIELDS } from "@/features/vendor-types/fields";
import { valuesSchema } from "@/features/vendor-types/schemas";
import { writeTypeProfile } from "@/features/vendor-types/tables";
import { writeVendorAudit } from "./vendor-audit";
import {
  addMemberSchema,
  adminTypeProfileSchema,
  cancelInviteSchema,
  catalogueArchiveSchema,
  catalogueItemSchema,
  memberRoleSchema,
  nameMatches,
  newVendorCheckSchema,
  removeMemberSchema,
  saveVendorDetailsSchema,
  transferOwnershipSchema,
  vendorNoteSchema,
} from "./vendor-schemas";

function fail(error: string) {
  return { ok: false as const, error };
}

function firstIssue(e: { issues: { message: string }[] }) {
  return e.issues[0]?.message ?? "Invalid input";
}

function revalidateVendor(vendor: { id: string; slug: string }) {
  revalidatePath(`/admin/vendors/${vendor.id}`);
  revalidatePath(`/app/store/${vendor.slug}`);
  revalidatePath(`/merchant-panel/${vendor.slug}`, "layout");
}

/** Saves every editable vendor column and records which ones changed. */
export async function adminSaveVendorDetails(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = saveVendorDetailsSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const d = parsed.data;

  const [before] = await db.select().from(vendors).where(eq(vendors.id, d.vendorId)).limit(1);
  if (!before) return fail("Vendor not found");

  // A store keeps its vendor type for life (its tables and tools hang off it), so it can only move between categories of that type.
  if (d.categoryId !== before.categoryId) {
    const [category] = await db.select({ vendorType: categories.vendorType }).from(categories).where(eq(categories.id, d.categoryId)).limit(1);
    if (!category) return fail("That category no longer exists. Pick another.");
    if (category.vendorType !== before.vendorType) {
      const label = isVendorType(before.vendorType) ? VENDOR_TYPE_INFO[before.vendorType].label.toLowerCase() : before.vendorType;
      return fail(`This store is a ${label}; it can only move to another category of that type.`);
    }
  }
  if ((d.latitude === null) !== (d.longitude === null)) return fail("Enter both latitude and longitude, or neither");

  const next = {
    name: d.name,
    phone: d.phone,
    upiVpa: d.upiVpa,
    city: d.city,
    area: d.area,
    description: d.description || null,
    latitude: d.latitude,
    longitude: d.longitude,
    serviceRadiusKm: d.serviceRadiusKm,
    deliveryFeePaise: rupeesToPaise(d.deliveryFeeRupees),
    minOrderPaise: rupeesToPaise(d.minOrderRupees),
    commissionBps: Math.round(d.commissionPercent * 100),
    mapsUrl: d.mapsUrl || null,
    plan: d.plan,
    acceptingOrders: d.acceptingOrders,
    categoryId: d.categoryId,
    gstBps: Math.round(d.gstPercent * 100),
    pricesIncludeGst: d.pricesIncludeGst,
    discountBps: Math.round(d.discountPercent * 100),
    bookingNoticeMinutes: d.bookingNoticeMinutes,
    cancelCutoffHours: d.cancelCutoffHours,
    coverUrl: d.coverUrl || null,
  };
  const changed: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(next) as (keyof typeof next)[]) {
    if (before[key] !== next[key]) changed[key] = { from: before[key], to: next[key] };
  }
  if (Object.keys(changed).length === 0) return { ok: true as const, changed: 0 };

  await db.update(vendors).set({ ...next, updatedAt: new Date() }).where(eq(vendors.id, before.id));
  await writeVendorAudit(db, { actorUserId: user.id, action: "vendor.update", entity: "vendor", entityId: before.id, data: { changed } });

  revalidatePath("/admin", "layout");
  revalidateVendor(before);
  return { ok: true as const, changed: Object.keys(changed).length };
}

/** An internal note on a store. Notes are insert-only: add a new one to correct an old one. */
export async function adminAddVendorNote(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = vendorNoteSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const [vendor] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.id, parsed.data.vendorId)).limit(1);
  if (!vendor) return fail("Vendor not found");
  // Not through writeVendorAudit: a note that failed to save must say so.
  try {
    await db.insert(storeAuditLog).values({ actorUserId: user.id, action: "vendor.note", entity: "vendor", entityId: vendor.id, data: { note: parsed.data.note } });
  } catch (err) {
    console.error("adminAddVendorNote failed", err instanceof Error ? err.message : err);
    return fail("Could not save the note. Try again.");
  }
  revalidatePath(`/admin/vendors/${vendor.id}`);
  return { ok: true as const };
}

// ─── Team ────────────────────────────────────────────────────────────

async function loadVendor(vendorId: string) {
  const [vendor] = await getDb().select({ id: vendors.id, slug: vendors.slug, name: vendors.name, loginUserId: vendors.loginUserId }).from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  return vendor ?? null;
}

/**
 * Gives someone access to a store's panel. A person who already has a RUXs
 * sign-in is added straight away; anyone else gets an invite that is accepted
 * the first time they sign in with that verified email.
 */
export async function adminAddVendorMember(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = addMemberSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const { vendorId, email, role } = parsed.data;
  const vendor = await loadVendor(vendorId);
  if (!vendor) return fail("Vendor not found");

  let existing: { id: string } | null = null;
  try {
    const match = exactEmailMatch(await hexclave.listUsers({ query: email, limit: 20 }), email);
    // Only an account that has proved it owns this address is added directly. Anyone can sign up
    // with somebody else's email and leave it unverified; that account gets an invite instead,
    // which is accepted only after the email is verified.
    existing = match && canAddDirectly(match) ? match : null;
  } catch (err) {
    console.error("adminAddVendorMember lookup failed", err instanceof Error ? err.message : err);
    return fail("The login service did not answer. Try again.");
  }

  if (existing) {
    const [added] = await db.insert(vendorMembers).values({ vendorId, userId: existing.id, role }).onConflictDoNothing().returning({ userId: vendorMembers.userId });
    if (!added) return fail("That person is already on this team. Change their role instead.");
    await writeVendorAudit(db, { actorUserId: user.id, action: "vendor.member_add", entity: "vendor", entityId: vendorId, data: { email, role } });
    revalidateVendor(vendor);
    return { ok: true as const, invited: false };
  }

  await db
    .insert(vendorInvites)
    .values({ vendorId, email, role, createdBy: user.id })
    .onConflictDoUpdate({ target: [vendorInvites.vendorId, vendorInvites.email], set: { role, createdBy: user.id }, setWhere: isNull(vendorInvites.acceptedAt) });
  await writeVendorAudit(db, { actorUserId: user.id, action: "vendor.member_invite", entity: "vendor", entityId: vendorId, data: { email, role } });
  revalidateVendor(vendor);
  return { ok: true as const, invited: true };
}

export async function adminCancelVendorInvite(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = cancelInviteSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const db = getDb();
  const vendor = await loadVendor(parsed.data.vendorId);
  if (!vendor) return fail("Vendor not found");
  const [gone] = await db
    .delete(vendorInvites)
    .where(and(eq(vendorInvites.id, parsed.data.inviteId), eq(vendorInvites.vendorId, vendor.id), isNull(vendorInvites.acceptedAt)))
    .returning({ email: vendorInvites.email });
  if (!gone) return fail("That invite was already used or withdrawn.");
  await writeVendorAudit(db, { actorUserId: user.id, action: "vendor.invite_cancel", entity: "vendor", entityId: vendor.id, data: { email: gone.email } });
  revalidateVendor(vendor);
  return { ok: true as const };
}

/** Changes a member's role. The last owner cannot be demoted: transfer ownership first. */
export async function adminSetVendorMemberRole(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = memberRoleSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const db = getDb();
  const { vendorId, userId, role } = parsed.data;
  const vendor = await loadVendor(vendorId);
  if (!vendor) return fail("Vendor not found");

  const result = await db.transaction(async (tx) => {
    const members = await tx.select().from(vendorMembers).where(eq(vendorMembers.vendorId, vendorId)).for("update");
    const member = members.find((m) => m.userId === userId);
    if (!member) return "That person is not on this team.";
    if (member.role === role) return null;
    if (member.role === "owner" && members.filter((m) => m.role === "owner").length <= 1) return "A store needs at least one owner. Make someone else an owner first.";
    await tx.update(vendorMembers).set({ role }).where(and(eq(vendorMembers.vendorId, vendorId), eq(vendorMembers.userId, userId)));
    await writeVendorAudit(tx, { actorUserId: user.id, action: "vendor.member_role", entity: "vendor", entityId: vendorId, data: { userId, from: member.role, to: role } });
    return null;
  });
  if (result) return fail(result);
  revalidateVendor(vendor);
  return { ok: true as const };
}

/** Takes panel access away. Refused for the last owner and for the store's generated merchant login. */
export async function adminRemoveVendorMember(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = removeMemberSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const db = getDb();
  const { vendorId, userId } = parsed.data;
  const vendor = await loadVendor(vendorId);
  if (!vendor) return fail("Vendor not found");
  if (vendor.loginUserId === userId) return fail("This is the store's merchant login. Reset its password or change its login ID instead.");

  const result = await db.transaction(async (tx) => {
    const members = await tx.select().from(vendorMembers).where(eq(vendorMembers.vendorId, vendorId)).for("update");
    const member = members.find((m) => m.userId === userId);
    if (!member) return "That person is not on this team.";
    if (member.role === "owner" && members.filter((m) => m.role === "owner").length <= 1) return "A store needs at least one owner. Make someone else an owner first.";
    await tx.delete(vendorMembers).where(and(eq(vendorMembers.vendorId, vendorId), eq(vendorMembers.userId, userId)));
    // Drop their used invite too, so the same email can be invited again later.
    await tx.delete(vendorInvites).where(and(eq(vendorInvites.vendorId, vendorId), eq(vendorInvites.acceptedUserId, userId)));
    await writeVendorAudit(tx, { actorUserId: user.id, action: "vendor.member_remove", entity: "vendor", entityId: vendorId, data: { userId, role: member.role } });
    return null;
  });
  if (result) return fail(result);
  revalidateVendor(vendor);
  return { ok: true as const };
}

/**
 * Makes one existing member the only owner; every other owner becomes staff.
 * Needs the store name typed back. Money, payout UPI and the login ID do not move:
 * edit those separately.
 */
export async function adminTransferVendorOwnership(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = transferOwnershipSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const { vendorId, userId, confirmName } = parsed.data;
  const vendor = await loadVendor(vendorId);
  if (!vendor) return fail("Vendor not found");
  if (!nameMatches(confirmName, vendor.name)) return fail("The name you typed does not match this store.");

  const result = await db.transaction(async (tx) => {
    const members = await tx.select().from(vendorMembers).where(eq(vendorMembers.vendorId, vendorId)).for("update");
    const target = members.find((m) => m.userId === userId);
    if (!target) return "That person is not on this team. Add them first.";
    const previousOwners = members.filter((m) => m.role === "owner" && m.userId !== userId).map((m) => m.userId);
    if (target.role === "owner" && previousOwners.length === 0) return "They are already the only owner.";
    await tx.update(vendorMembers).set({ role: "owner" }).where(and(eq(vendorMembers.vendorId, vendorId), eq(vendorMembers.userId, userId)));
    if (previousOwners.length > 0) {
      await tx.update(vendorMembers).set({ role: "staff" }).where(and(eq(vendorMembers.vendorId, vendorId), inArray(vendorMembers.userId, previousOwners)));
    }
    await writeVendorAudit(tx, { actorUserId: user.id, action: "vendor.ownership_transfer", entity: "vendor", entityId: vendorId, data: { to: userId, previousOwners } });
    return null;
  });
  if (result) return fail(result);
  revalidateVendor(vendor);
  return { ok: true as const };
}

// ─── Catalogue, on the merchant's behalf ─────────────────────────────

/** Renames, re-prices or shows/hides one catalogue item. The item must belong to the vendor. */
export async function adminUpdateCatalogueItem(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = catalogueItemSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const db = getDb();
  const { vendorId, kind, itemId, name, live } = parsed.data;
  const pricePaise = rupeesToPaise(parsed.data.priceRupees);
  const vendor = await loadVendor(vendorId);
  if (!vendor) return fail("Vendor not found");
  const now = new Date();

  let updated: { id: string } | undefined;
  if (kind === "product") {
    [updated] = await db.update(products).set({ name, pricePaise, isAvailable: live }).where(and(eq(products.id, itemId), eq(products.vendorId, vendorId), isNull(products.archivedAt))).returning({ id: products.id });
  } else if (kind === "service") {
    [updated] = await db.update(services).set({ name, pricePaise, isActive: live, updatedAt: now }).where(and(eq(services.id, itemId), eq(services.vendorId, vendorId), isNull(services.archivedAt))).returning({ id: services.id });
  } else if (kind === "kids_service") {
    [updated] = await db.update(kidsServices).set({ title: name, pricePaise, isActive: live, updatedAt: now }).where(and(eq(kidsServices.id, itemId), eq(kidsServices.vendorId, vendorId), isNull(kidsServices.archivedAt))).returning({ id: kidsServices.id });
  } else {
    [updated] = await db
      .update(kidsWorkshops)
      .set({ title: name, pricePaise, publicationState: live ? "published" : "draft", updatedAt: now })
      .where(and(eq(kidsWorkshops.id, itemId), eq(kidsWorkshops.vendorId, vendorId), ne(kidsWorkshops.publicationState, "archived")))
      .returning({ id: kidsWorkshops.id });
  }
  if (!updated) return fail("Item not found, or it is archived. Restore it first.");

  await writeVendorAudit(db, { actorUserId: user.id, action: "vendor.item_update", entity: "vendor", entityId: vendorId, data: { kind, itemId, name, pricePaise, live } });
  revalidateVendor(vendor);
  return { ok: true as const };
}

/** Archives or restores a catalogue item. Items are never deleted: orders and bookings point at them. */
export async function adminArchiveCatalogueItem(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = catalogueArchiveSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const db = getDb();
  const { vendorId, kind, itemId, archived } = parsed.data;
  const vendor = await loadVendor(vendorId);
  if (!vendor) return fail("Vendor not found");
  const now = new Date();
  const archivedAt = archived ? now : null;

  let updated: { id: string } | undefined;
  // Every kind comes back hidden on restore, so the admin or owner publishes it deliberately.
  if (kind === "product") {
    [updated] = await db.update(products).set({ archivedAt, isAvailable: false }).where(and(eq(products.id, itemId), eq(products.vendorId, vendorId))).returning({ id: products.id });
  } else if (kind === "service") {
    [updated] = await db.update(services).set({ archivedAt, isActive: false, updatedAt: now }).where(and(eq(services.id, itemId), eq(services.vendorId, vendorId))).returning({ id: services.id });
  } else if (kind === "kids_service") {
    // A restored class comes back hidden, so the admin or owner publishes it deliberately.
    [updated] = await db.update(kidsServices).set({ archivedAt, isActive: false, updatedAt: now }).where(and(eq(kidsServices.id, itemId), eq(kidsServices.vendorId, vendorId))).returning({ id: kidsServices.id });
  } else {
    [updated] = await db
      .update(kidsWorkshops)
      .set({ publicationState: archived ? "archived" : "draft", updatedAt: now })
      .where(and(eq(kidsWorkshops.id, itemId), eq(kidsWorkshops.vendorId, vendorId)))
      .returning({ id: kidsWorkshops.id });
  }
  if (!updated) return fail("Item not found");

  await writeVendorAudit(db, { actorUserId: user.id, action: archived ? "vendor.item_archive" : "vendor.item_restore", entity: "vendor", entityId: vendorId, data: { kind, itemId } });
  revalidateVendor(vendor);
  return { ok: true as const };
}

// ─── Type-specific profile ───────────────────────────────────────────

/** Saves the type-specific profile (kitchen, clinic, studio…) for the merchant, suspended stores included. */
export async function adminSaveTypeProfile(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = adminTypeProfileSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const db = getDb();
  const [vendor] = await db.select({ id: vendors.id, slug: vendors.slug, vendorType: vendors.vendorType, businessType: vendors.businessType }).from(vendors).where(eq(vendors.id, parsed.data.vendorId)).limit(1);
  if (!vendor) return fail("Vendor not found");
  const type = toVendorType(vendor.vendorType, vendor.businessType);
  const values = valuesSchema(PROFILE_FIELDS[type]).safeParse(parsed.data.values);
  if (!values.success) return fail(values.error.issues[0]?.message ?? "Check the highlighted fields");

  await writeTypeProfile(db, vendor.id, type, values.data);
  await writeVendorAudit(db, { actorUserId: user.id, action: "vendor.profile_update", entity: "vendor", entityId: vendor.id, data: { type, fields: Object.keys(values.data) } });
  revalidateVendor(vendor);
  return { ok: true as const };
}

// ─── New-vendor checks ───────────────────────────────────────────────

/** The store URLs suggestSlug may propose for `root`, so one query tells which are taken. */
function candidateSlugs(root: string, area: string): string[] {
  const out = [root];
  const taken = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const next = suggestSlug(root, taken, area);
    if (!next) break;
    out.push(next);
    taken.add(next);
  }
  return Array.from(new Set(out));
}

/** Live checks for the new-vendor form: is the store URL free (with a suggestion when not), and who already uses this phone. */
export async function adminCheckNewVendor(input: unknown) {
  await requireAdmin();
  const parsed = newVendorCheckSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid input");
  const db = getDb();
  const { slug, name, area } = parsed.data;
  const phone = normalizeIndianMobile(parsed.data.phone);

  const root = (slug || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const [likeRows, phoneRows] = await Promise.all([
    // Every slug sharing the first word is enough to find a free suffix.
    root.length >= 3 ? db.select({ slug: vendors.slug }).from(vendors).where(inArray(vendors.slug, candidateSlugs(root, area))) : Promise.resolve([]),
    phone ? db.select({ id: vendors.id, name: vendors.name, status: vendors.status }).from(vendors).where(eq(vendors.phone, phone)).limit(5) : Promise.resolve([]),
  ]);
  const taken = likeRows.map((r) => r.slug);
  const slugTaken = slug.length >= 3 && taken.includes(slug);
  return { ok: true as const, slugTaken, suggestion: slugTaken ? suggestSlug(slug, taken, area) : "", phoneMatches: phoneRows };
}
