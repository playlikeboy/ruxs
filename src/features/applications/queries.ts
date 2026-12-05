import "server-only";
import { and, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, vendorApplications, vendors } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";

export type ApplicationStatus = "new" | "contacted" | "approved" | "rejected";

export interface ApplicationFilter {
  status?: ApplicationStatus;
  categoryId?: string;
  /** Business, owner, phone, email, area or city. */
  q?: string;
  page?: number;
  limit?: number;
}

/** ILIKE pattern for a free-text search; escapes %, _ and \ so they match literally. */
function containsPattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
}

/**
 * Applications for /admin/applications, newest first, paginated in SQL.
 * Each row also says what else shares its phone number: other applications
 * (a repeat submission) and existing stores (already onboarded).
 */
export async function getApplications(filter: ApplicationFilter) {
  await requireAdmin();
  const db = getDb();
  const limit = Math.max(1, Math.min(100, filter.limit ?? 25));
  const needle = filter.q?.trim();
  const pattern = needle ? containsPattern(needle) : null;
  // People search phones the way they say them: "98765 43210" must find +919876543210.
  const digits = needle?.replace(/\D/g, "") ?? "";
  const where = and(
    filter.status ? eq(vendorApplications.status, filter.status) : undefined,
    filter.categoryId ? eq(vendorApplications.categoryId, filter.categoryId) : undefined,
    pattern
      ? or(
          ilike(vendorApplications.businessName, pattern),
          ilike(vendorApplications.ownerName, pattern),
          ilike(vendorApplications.phone, pattern),
          digits.length >= 4 ? ilike(vendorApplications.phone, `%${digits.slice(-10)}%`) : undefined,
          ilike(vendorApplications.email, pattern),
          ilike(vendorApplications.area, pattern),
          ilike(vendorApplications.city, pattern)
        )
      : undefined
  );

  const [[totalRow], counts, categoryRows] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(vendorApplications).where(where),
    db.select({ status: vendorApplications.status, n: sql<number>`count(*)::int` }).from(vendorApplications).groupBy(vendorApplications.status),
    db
      .select({ id: vendorApplications.categoryId, label: categories.label, n: sql<number>`count(*)::int` })
      .from(vendorApplications)
      .leftJoin(categories, eq(vendorApplications.categoryId, categories.id))
      .groupBy(vendorApplications.categoryId, categories.label)
      .orderBy(categories.label),
  ]);
  const total = totalRow?.n ?? 0;
  const totalPages = Math.ceil(total / limit) || 1;
  const page = Math.min(Math.max(1, Math.floor(Number.isFinite(filter.page) ? filter.page! : 1)), totalPages);

  const rows = await db
    .select({ app: vendorApplications, categoryLabel: categories.label })
    .from(vendorApplications)
    .leftJoin(categories, eq(vendorApplications.categoryId, categories.id))
    .where(where)
    .orderBy(desc(vendorApplications.createdAt), desc(vendorApplications.id))
    .limit(limit)
    .offset((page - 1) * limit);

  const phones = Array.from(new Set(rows.map((r) => r.app.phone)));
  const ids = rows.map((r) => r.app.id);
  const [sameApplications, sameVendors] = phones.length
    ? await Promise.all([
        db.select({ phone: vendorApplications.phone, n: sql<number>`count(*)::int` }).from(vendorApplications).where(inArray(vendorApplications.phone, phones)).groupBy(vendorApplications.phone),
        db.select({ id: vendors.id, name: vendors.name, phone: vendors.phone, status: vendors.status }).from(vendors).where(inArray(vendors.phone, phones)),
      ])
    : [[], []];
  const applicationCount = new Map(sameApplications.map((r) => [r.phone, r.n]));

  return {
    rows: rows.map((r) => ({
      ...r,
      // Other applications from the same number (this one excluded).
      otherApplications: Math.max(0, (applicationCount.get(r.app.phone) ?? 1) - 1),
      // Stores already using the number, other than the one this application created.
      existingVendors: sameVendors.filter((v) => v.phone === r.app.phone && v.id !== r.app.vendorId).map((v) => ({ id: v.id, name: v.name, status: v.status })),
    })),
    ids,
    counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Partial<Record<ApplicationStatus, number>>,
    categories: categoryRows.map((c) => ({ id: c.id, label: c.label ?? c.id, count: c.n })),
    total,
    totalPages,
    page,
    limit,
  };
}

export async function getApplication(id: string) {
  await requireAdmin();
  const [row] = await getDb().select().from(vendorApplications).where(eq(vendorApplications.id, id)).limit(1);
  return row ?? null;
}

/** For the new-vendor screen: other stores and applications on this application's phone number. */
export async function getApplicationDuplicates(application: { id: string; phone: string }) {
  await requireAdmin();
  const db = getDb();
  const [vendorRows, applicationRows] = await Promise.all([
    db.select({ id: vendors.id, name: vendors.name, status: vendors.status }).from(vendors).where(eq(vendors.phone, application.phone)).limit(5),
    db
      .select({ id: vendorApplications.id, businessName: vendorApplications.businessName, status: vendorApplications.status })
      .from(vendorApplications)
      .where(and(eq(vendorApplications.phone, application.phone), ne(vendorApplications.id, application.id)))
      .limit(5),
  ]);
  return { vendors: vendorRows, applications: applicationRows };
}
