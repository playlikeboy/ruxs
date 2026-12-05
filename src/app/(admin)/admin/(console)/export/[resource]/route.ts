import type { NextRequest } from "next/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { adminExportResponse } from "@/features/exports/admin";
import { ADMIN_EXPORT_RESOURCES } from "@/features/exports/columns";

const resourceSchema = z.enum(ADMIN_EXPORT_RESOURCES);

/**
 * GET /admin/export/<resource>?<the list's own filters>
 * The whole filtered list as a streamed CSV. Platform admins only: signed-out
 * visitors go to the admin sign-in, everyone else gets a 404.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  await requireAdmin();
  const resource = resourceSchema.safeParse((await ctx.params).resource);
  if (!resource.success) notFound();
  return adminExportResponse(resource.data, request.nextUrl.searchParams);
}
