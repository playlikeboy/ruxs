"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { homeBanners } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { writeOpsAudit } from "@/features/admin/ops-audit";
import { bannerIdSchema, bannerSchema } from "./schemas";

function refresh() {
  revalidatePath("/admin/banners");
  revalidatePath("/app");
}

export async function saveBannerAction(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = bannerSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the slide details" };
  const { id, subtitle, imageUrl, ctaLabel, startsAt, endsAt, ...rest } = parsed.data;
  const values = {
    ...rest,
    subtitle: subtitle || null,
    imageUrl: imageUrl || null,
    ctaLabel: ctaLabel || null,
    startsAt: startsAt ? new Date(startsAt) : null,
    endsAt: endsAt ? new Date(endsAt) : null,
    updatedAt: new Date(),
  };
  try {
    const db = getDb();
    if (id) {
      const [row] = await db.update(homeBanners).set(values).where(eq(homeBanners.id, id)).returning({ id: homeBanners.id });
      if (!row) return { ok: false as const, error: "Slide not found" };
      await writeOpsAudit(db, { actorUserId: user.id, action: "home_banner.update", entity: "home_banner", entityId: id, data: { label: values.title, changes: [values.isActive ? "showing" : "hidden"] } });
    } else {
      const [created] = await db.insert(homeBanners).values(values).returning({ id: homeBanners.id });
      await writeOpsAudit(db, { actorUserId: user.id, action: "home_banner.create", entity: "home_banner", entityId: created!.id, data: { label: values.title } });
    }
  } catch (err) {
    console.error("saveBanner failed", err);
    return { ok: false as const, error: "Could not save the slide. Try again." };
  }
  refresh();
  return { ok: true as const };
}

/** Slides are not referenced by orders or money, so removing one deletes it. */
export async function deleteBannerAction(input: unknown) {
  const { user } = await requireAdmin();
  const parsed = bannerIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid slide" };
  const db = getDb();
  const [gone] = await db.delete(homeBanners).where(eq(homeBanners.id, parsed.data.id)).returning({ title: homeBanners.title });
  if (!gone) return { ok: false as const, error: "Slide not found" };
  await writeOpsAudit(db, { actorUserId: user.id, action: "home_banner.delete", entity: "home_banner", entityId: parsed.data.id, data: { label: gone.title } });
  refresh();
  return { ok: true as const };
}
