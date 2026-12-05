import type { NextRequest } from "next/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireSeller } from "@/features/store/seller-auth";
import { sellerExportResponse } from "@/features/exports/seller";
import { SELLER_EXPORT_RESOURCES } from "@/features/exports/columns";

const resourceSchema = z.enum(SELLER_EXPORT_RESOURCES);

/**
 * GET /seller-portal/export/<resource>?<the list's own filters>
 * The whole filtered list as a streamed CSV. Seller-portal operators only:
 * signed-out visitors go to the portal sign-in, everyone else gets a 404.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  await requireSeller();
  const resource = resourceSchema.safeParse((await ctx.params).resource);
  if (!resource.success) notFound();
  return sellerExportResponse(resource.data, request.nextUrl.searchParams);
}
