import { todayIST } from "@/core/time";
import { requireAdmin } from "@/lib/auth/session";
import { getAdminAnalyticsCohorts, getAdminAnalyticsMain, getAdminAnalyticsMisc } from "@/features/analytics/admin-queries";
import { adminCohortTables, adminMainTables, adminMiscTables } from "@/features/analytics/admin-view";
import { tableCsvResponse } from "@/features/analytics/export";
import { parseAdminFilters } from "@/features/analytics/filters";

/** CSV for one analytics table, with the same filters as the page (GET /admin/analytics/export?table=vendors&…). */
export async function GET(request: Request) {
  await requireAdmin();
  const url = new URL(request.url);
  const sp = Object.fromEntries(url.searchParams);
  const filters = parseAdminFilters(sp, todayIST());
  const table = sp.table ?? "";
  const tables =
    table === "applications"
      ? adminMiscTables(await getAdminAnalyticsMisc(filters))
      : table === "cohorts"
        ? adminCohortTables(await getAdminAnalyticsCohorts(filters))
        : adminMainTables(await getAdminAnalyticsMain(filters));
  return tableCsvResponse("admin-analytics", tables[table]);
}
