import { todayIST } from "@/core/time";
import { requireVendorModule } from "@/lib/auth/session";
import { tableCsvResponse } from "@/features/analytics/export";
import { parseMerchantFilters } from "@/features/analytics/filters";
import { getMerchantAnalyticsCohorts, getMerchantAnalyticsItems, getMerchantAnalyticsMain } from "@/features/analytics/merchant-queries";
import { merchantCohortTables, merchantFlavour, merchantItemTables, merchantMainTables } from "@/features/analytics/merchant-view";

/** CSV for one of this vendor's analytics tables, with the same filters as the page. */
export async function GET(request: Request, { params }: { params: Promise<{ vendor: string }> }) {
  const { vendor: slug } = await params;
  // Same gate as the page; the queries below scope by the vendorId requireVendorAccess resolves from this slug.
  const access = await requireVendorModule(slug, "analytics", ["owner", "staff"]);
  const flavour = merchantFlavour(access.vendorType);
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const filters = parseMerchantFilters(sp, todayIST());
  const table = sp.table ?? "";
  const tables =
    table === "items"
      ? merchantItemTables(await getMerchantAnalyticsItems(slug, filters), flavour)
      : table === "cohorts"
        ? merchantCohortTables(await getMerchantAnalyticsCohorts(slug, filters), flavour)
        : merchantMainTables(await getMerchantAnalyticsMain(slug, filters), flavour);
  return tableCsvResponse(`${slug}-analytics`, tables[table]);
}
