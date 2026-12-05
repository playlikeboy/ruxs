import { Suspense } from "react";
import { WEEKDAYS } from "@/core/analytics";
import { todayIST } from "@/core/time";
import { requireVendorModule } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/card";
import { AnalyticsFilterBar, type FilterField } from "@/features/analytics/components/filter-bar";
import { MerchantCohortSection, MerchantItemsSection, MerchantMainSection, MerchantMiscSection } from "@/features/analytics/components/merchant-sections";
import { KpiSkeleton, SectionSkeleton } from "@/features/analytics/components/section-skeleton";
import {
  MERCHANT_KIND_LABELS,
  MERCHANT_PARAM_KEYS,
  MERCHANT_SPLITS,
  MERCHANT_SPLIT_LABELS,
  PAY_METHOD_LABELS,
  STATUS_GROUPS,
  STATUS_GROUP_LABELS,
  parseMerchantFilters,
  withParams,
  type SearchParams,
} from "@/features/analytics/filters";
import { getMerchantAnalyticsCohorts, getMerchantAnalyticsItems, getMerchantAnalyticsMain, getMerchantAnalyticsMisc, getMerchantAnalyticsOptions } from "@/features/analytics/merchant-queries";
import { merchantFlavour } from "@/features/analytics/merchant-view";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ params, searchParams }: { params: Promise<{ vendor: string }>; searchParams: Promise<SearchParams> }) {
  const { vendor: slug } = await params;
  // The slug only picks the vendor; every query scopes by the vendorId this guard resolves.
  const access = await requireVendorModule(slug, "analytics", ["owner", "staff"]);
  const flavour = merchantFlavour(access.vendorType);
  const sp = await searchParams;
  const parsed = parseMerchantFilters(sp, todayIST());
  // A vendor with one order type has nothing to split by type: fall back to payment method.
  const multiKind = flavour.kinds.length > 1;
  const splits = MERCHANT_SPLITS.filter((s) => s !== "kind" || multiKind);
  const filters = { ...parsed, split: splits.includes(parsed.split) ? parsed.split : ("pay" as const) };
  const base = `/merchant-panel/${slug}/analytics`;
  const options = await getMerchantAnalyticsOptions(slug);

  // One query at a time on the request's connection; each section streams in as its own finishes.
  const main = getMerchantAnalyticsMain(slug, filters);
  const items = main.then(() => getMerchantAnalyticsItems(slug, filters));
  const misc = items.then(() => getMerchantAnalyticsMisc(slug, filters));
  const cohorts = misc.then(() => getMerchantAnalyticsCohorts(slug, filters));
  const exportHref = (table: string) => `${base}/export${withParams({ ...sp, table }, {}, [...MERCHANT_PARAM_KEYS, "table"])}`;

  const fields: FilterField[] = [
    { name: "item", label: flavour.items, value: filters.item, options: options.items.map((i) => ({ value: i.id, label: i.name })) },
    ...(multiKind ? [{ name: "kind", label: flavour.hasPlans ? "Plan or one-time" : "Booking type", value: filters.kind, options: flavour.kinds.map((k) => ({ value: k, label: MERCHANT_KIND_LABELS[k] })) }] : []),
    { name: "pay", label: "Payment method", value: filters.pay, options: flavour.payMethods.map((m) => ({ value: m, label: PAY_METHOD_LABELS[m] })) },
    { name: "status", label: "Status", value: filters.status, options: STATUS_GROUPS.map((s) => ({ value: s, label: STATUS_GROUP_LABELS[s] })) },
    { name: "dow", label: "Weekday", value: filters.dow, options: WEEKDAYS.map((d, i) => ({ value: String(i + 1), label: d })) },
  ];
  const sectionKey = JSON.stringify(filters);

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Analytics"
        description={
          flavour.booking
            ? "Bookings, sales and clients for your practice. Sales are the booked prices of confirmed and completed bookings, not payments received."
            : flavour.hasPlans
              ? "Plan deliveries, one-time orders and sales. Sales use the price each order was placed at, not payments received."
              : "Orders, sales and best sellers. Sales use the price each order was placed at, not payments received."
        }
      />
      <AnalyticsFilterBar
        basePath={base}
        sp={sp}
        keys={MERCHANT_PARAM_KEYS}
        filters={filters}
        split={filters.split}
        splitOptions={splits.map((s) => ({ value: s, label: MERCHANT_SPLIT_LABELS[s] }))}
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
        <MerchantMainSection data={main} flavour={flavour} exportHref={exportHref} />
      </Suspense>
      <Suspense key={`items:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading best sellers" />}>
        <MerchantItemsSection data={items} flavour={flavour} exportHref={exportHref} />
      </Suspense>
      <Suspense key={`misc:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading billing and reviews" />}>
        <MerchantMiscSection data={misc} flavour={flavour} />
      </Suspense>
      <Suspense key={`cohort:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading retention" />}>
        <MerchantCohortSection data={cohorts} flavour={flavour} exportHref={exportHref} />
      </Suspense>
    </div>
  );
}
