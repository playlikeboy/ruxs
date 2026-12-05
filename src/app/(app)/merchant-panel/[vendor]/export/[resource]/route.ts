import type { NextRequest } from "next/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireVendorAccess } from "@/lib/auth/session";
import { merchantExportResponse } from "@/features/exports/merchant";
import { MERCHANT_EXPORT_RESOURCES } from "@/features/exports/columns";

const resourceSchema = z.enum(MERCHANT_EXPORT_RESOURCES);

/**
 * GET /merchant-panel/<store>/export/<resource>?<filters>
 * One store's own list as a streamed CSV. The slug only says which store is
 * asked for: requireVendorAccess() decides whether this member may see it, and
 * merchantExportResponse() takes the vendorId from that check, then applies the
 * per-export tool and role rules (money files are owner-only).
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ vendor: string; resource: string }> }) {
  const { vendor: slug, resource: rawResource } = await ctx.params;
  await requireVendorAccess(slug);
  const resource = resourceSchema.safeParse(rawResource);
  if (!resource.success) notFound();
  return merchantExportResponse(slug, resource.data, request.nextUrl.searchParams);
}
