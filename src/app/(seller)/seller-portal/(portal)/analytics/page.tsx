import { Suspense } from "react";
import { todayIST } from "@/core/time";
import { requireSeller } from "@/features/store/seller-auth";
import { PAGE, PageHeader } from "@/features/store/seller-components/seller-ui";
import { AnalyticsFilterBar, type FilterField } from "@/features/analytics/components/filter-bar";
import { KpiSkeleton, SectionSkeleton } from "@/features/analytics/components/section-skeleton";
import { SellerCohortSection, SellerItemsSection, SellerMainSection, SellerMiscSection } from "@/features/analytics/components/seller-sections";
import {
  AGE_BANDS,
  AGE_BAND_LABELS,
  SELLER_PARAM_KEYS,
  SELLER_SPLITS,
  SELLER_SPLIT_LABELS,
  STORE_STATUS_FILTERS,
  parseSellerFilters,
  withParams,
  type SearchParams,
} from "@/features/analytics/filters";
import { getSellerAnalyticsCohorts, getSellerAnalyticsItems, getSellerAnalyticsMain, getSellerAnalyticsMisc, getSellerAnalyticsOptions } from "@/features/analytics/seller-queries";
import { statusLabel } from "@/features/analytics/view";

export const metadata = { title: "Analytics" };

const BASE = "/seller-portal/analytics";

export default async function SellerAnalyticsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireSeller();
  const sp = await searchParams;
  const filters = parseSellerFilters(sp, todayIST());
  const options = await getSellerAnalyticsOptions();

  // One query at a time on the request's connection; each section streams in as its own finishes.
  const main = getSellerAnalyticsMain(filters);
  const items = main.then(() => getSellerAnalyticsItems(filters));
  const misc = items.then(() => getSellerAnalyticsMisc(filters));
  const cohorts = misc.then(() => getSellerAnalyticsCohorts(filters));
  const exportHref = (table: string) => `${BASE}/export${withParams({ ...sp, table }, {}, [...SELLER_PARAM_KEYS, "table"])}`;

  const fields: FilterField[] = [
    { name: "cat", label: "Product category", value: filters.cat, options: options.categories.map((c) => ({ value: c.id, label: c.name })) },
    { name: "product", label: "Product", value: filters.product, search: true, options: options.products.map((p) => ({ value: p.slug, label: p.name })) },
    { name: "collection", label: "Collection", value: filters.collection, options: options.collections.map((c) => ({ value: c.slug, label: c.title })) },
    { name: "age", label: "Age range", value: filters.age, options: AGE_BANDS.map((a) => ({ value: a, label: AGE_BAND_LABELS[a] })) },
    {
      name: "pay",
      label: "Payment method",
      value: filters.pay,
      options: [
        { value: "online", label: "Online" },
        { value: "cod", label: "Cash on delivery" },
      ],
    },
    { name: "status", label: "Order status", value: filters.status, options: STORE_STATUS_FILTERS.map((s) => ({ value: s, label: statusLabel(s) })) },
    { name: "state", label: "State", value: filters.state, options: options.states.map((s) => ({ value: s, label: s })) },
    { name: "zone", label: "Shipping zone", value: filters.zone, options: [...options.zones.map((z) => ({ value: z, label: z })), { value: "none", label: "No zone saved" }] },
    {
      name: "coupon",
      label: "Coupon used",
      value: filters.coupon,
      options: [
        { value: "yes", label: "Yes" },
        { value: "no", label: "No" },
      ],
    },
  ];
  const sectionKey = JSON.stringify(filters);

  return (
    <div className={PAGE}>
      <PageHeader
        title="Analytics"
        description="RUXs Store sales, products and customers. Sales count booked orders (placed, packed, out for delivery or delivered) by the date the order was created; they are order values, not money received."
      />
      <AnalyticsFilterBar
        basePath={BASE}
        sp={sp}
        keys={SELLER_PARAM_KEYS}
        filters={filters}
        split={filters.split}
        splitOptions={SELLER_SPLITS.map((s) => ({ value: s, label: SELLER_SPLIT_LABELS[s] }))}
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
        <SellerMainSection data={main} exportHref={exportHref} />
      </Suspense>
      <Suspense key={`items:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading products" />}>
        <SellerItemsSection data={items} exportHref={exportHref} />
      </Suspense>
      <Suspense key={`misc:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading returns and reviews" />}>
        <SellerMiscSection data={misc} booked={main} />
      </Suspense>
      <Suspense key={`cohort:${sectionKey}`} fallback={<SectionSkeleton rows={1} label="Loading retention" />}>
        <SellerCohortSection data={cohorts} exportHref={exportHref} />
      </Suspense>
    </div>
  );
}
