import { Suspense } from "react";
import { todayIST } from "@/core/time";
import { requireAdmin } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/card";
import { getAdminAnalyticsCohorts, getAdminAnalyticsMain, getAdminAnalyticsMisc, getAdminAnalyticsOptions } from "@/features/analytics/admin-queries";
import { AdminCohortSection, AdminMainSection, AdminMiscSection } from "@/features/analytics/components/admin-sections";
import { AnalyticsFilterBar, type FilterField } from "@/features/analytics/components/filter-bar";
import { KpiSkeleton, SectionSkeleton } from "@/features/analytics/components/section-skeleton";
import {
  ADMIN_PARAM_KEYS,
  ADMIN_SOURCES,
  ADMIN_SOURCE_LABELS,
  ADMIN_SPLITS,
  ADMIN_SPLIT_LABELS,
  PAY_METHODS,
  PAY_METHOD_LABELS,
  STATUS_GROUPS,
  STATUS_GROUP_LABELS,
  TYPE_GROUPS,
  TYPE_GROUP_LABELS,
  parseAdminFilters,
  withParams,
  type SearchParams,
} from "@/features/analytics/filters";

export const metadata = { title: "Analytics" };

const BASE = "/admin/analytics";

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin();
  const sp = await searchParams;
  const filters = parseAdminFilters(sp, todayIST());
  const options = await getAdminAnalyticsOptions();

  // One query at a time on the request's connection; each section streams in as its own finishes.
  const main = getAdminAnalyticsMain(filters);
  const misc = main.then(() => getAdminAnalyticsMisc(filters));
  const cohorts = misc.then(() => getAdminAnalyticsCohorts(filters));
  const exportHref = (table: string) => `${BASE}/export${withParams({ ...sp, table }, {}, [...ADMIN_PARAM_KEYS, "table"])}`;

  const areas = filters.city ? options.areas.filter((a) => a.city === filters.city) : options.areas;
  const fields: FilterField[] = [
    { name: "type", label: "Vendor type", value: filters.type, options: TYPE_GROUPS.map((t) => ({ value: t, label: TYPE_GROUP_LABELS[t] })) },
    { name: "vendor", label: "Vendor", value: filters.vendor, search: true, options: options.vendors.map((v) => ({ value: v.slug, label: v.name })) },
    { name: "category", label: "Category", value: filters.category, options: options.categories.map((c) => ({ value: c.id, label: c.label })) },
    { name: "city", label: "City", value: filters.city, options: options.cities.map((c) => ({ value: c, label: c })) },
    { name: "area", label: "Area", value: filters.area, options: [...new Set(areas.map((a) => a.area))].map((a) => ({ value: a, label: a })) },
    { name: "pay", label: "Payment method", value: filters.pay, options: PAY_METHODS.map((m) => ({ value: m, label: PAY_METHOD_LABELS[m] })) },
    { name: "status", label: "Status", value: filters.status, options: STATUS_GROUPS.map((s) => ({ value: s, label: STATUS_GROUP_LABELS[s] })) },
    { name: "source", label: "Order type", value: filters.source, options: ADMIN_SOURCES.map((s) => ({ value: s, label: ADMIN_SOURCE_LABELS[s] })) },
    {
      name: "hh",
      label: "Households",
      value: filters.hh,
      options: [
        { value: "new", label: "New in this period" },
        { value: "returning", label: "Returning" },
      ],
    },
  ];
  const sectionKey = JSON.stringify(filters);

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Analytics"
        description="Sales, orders and households across every vendor and RUXs Store. Sales count delivered plan deliveries and orders or bookings that were placed and not cancelled; they are order values, not money received."
      />
      <AnalyticsFilterBar
        basePath={BASE}
        sp={sp}
        keys={ADMIN_PARAM_KEYS}
        filters={filters}
        split={filters.split}
        splitOptions={ADMIN_SPLITS.map((s) => ({ value: s, label: ADMIN_SPLIT_LABELS[s] }))}
        fields={fields}
      />
      <Suspense
        key={`main:${sectionKey}`}
        fallback={
          <div className="space-y-6">
            <KpiSkeleton />
            <SectionSkeleton rows={2} />
          </div>
        }
      >
        <AdminMainSection data={main} exportHref={exportHref} />
      </Suspense>
      <Suspense key={`misc:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading platform activity" />}>
        <AdminMiscSection data={misc} exportHref={exportHref} />
      </Suspense>
      <Suspense key={`cohort:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading retention" />}>
        <AdminCohortSection data={cohorts} exportHref={exportHref} />
      </Suspense>
    </div>
  );
}
