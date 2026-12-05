import { todayIST } from "@/core/time";
import { requireSeller } from "@/features/store/seller-auth";
import { tableCsvResponse } from "@/features/analytics/export";
import { parseSellerFilters } from "@/features/analytics/filters";
import { getSellerAnalyticsCohorts, getSellerAnalyticsItems, getSellerAnalyticsMain } from "@/features/analytics/seller-queries";
import { sellerCohortTables, sellerItemTables, sellerMainTables } from "@/features/analytics/seller-view";

const ITEM_TABLES = new Set(["products", "categories", "ages"]);

/** CSV for one analytics table, with the same filters as the page (GET /seller-portal/analytics/export?table=products&…). */
export async function GET(request: Request) {
  await requireSeller();
  const url = new URL(request.url);
  const sp = Object.fromEntries(url.searchParams);
  const filters = parseSellerFilters(sp, todayIST());
  const table = sp.table ?? "";
  const tables = ITEM_TABLES.has(table)
    ? sellerItemTables(await getSellerAnalyticsItems(filters))
    : table === "cohorts"
      ? sellerCohortTables(await getSellerAnalyticsCohorts(filters))
      : sellerMainTables(await getSellerAnalyticsMain(filters));
  return tableCsvResponse("store-analytics", tables[table]);
}
