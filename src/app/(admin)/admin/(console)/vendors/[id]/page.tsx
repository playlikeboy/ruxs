import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, LifeBuoy } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { formatINR } from "@/core/money";
import { parseVendorTab, type VendorTab } from "@/core/vendor-admin";
import { VENDOR_TYPE_INFO, canUseModule, toVendorType } from "@/core/vendor-types";
import { getAdminVendorSummary } from "@/features/admin/vendor-queries";
import { VendorTabsNav } from "@/features/admin/components/vendor-tabs-nav";
import { VendorStatusControls } from "@/features/admin/components/vendor-status-controls";
import {
  ActivitySection,
  BillingSection,
  CatalogueSection,
  DangerSection,
  EditSection,
  HouseholdsSection,
  OrdersSection,
  OverviewSection,
  ProfileSection,
  ReviewsSection,
  TeamSection,
  VendorStatusPill,
  fmtDate,
  vendorTabHref,
} from "@/features/admin/components/vendor-detail-sections";

export const metadata: Metadata = { title: "Vendor" };

export default async function AdminVendorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; page?: string }> }) {
  const [{ id }, { tab: rawTab, page: rawPage }] = await Promise.all([params, searchParams]);
  const data = await getAdminVendorSummary(id);
  if (!data) notFound();
  const { vendor, summary, categoryLabel } = data;
  const tab = parseVendorTab(rawTab);
  const type = toVendorType(vendor.vendorType, vendor.businessType);
  const info = VENDOR_TYPE_INFO[type];
  const booking = info.fulfilment === "booking";
  const kids = canUseModule(type, "kids");
  // Kids providers have their own public page; everyone else uses the store page.
  const publicHref = kids ? `/app/kids/providers/${vendor.slug}` : `/app/store/${vendor.slug}`;
  const suspended = vendor.status === "suspended";

  const tabs: { id: VendorTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "catalogue", label: info.nouns.catalogueShort },
    { id: "orders", label: booking ? "Bookings" : "Orders" },
    { id: "households", label: info.nouns.customers },
    { id: "billing", label: "Billing" },
    { id: "team", label: "Team & login" },
    { id: "profile", label: "Profile" },
    { id: "reviews", label: "Reviews" },
    { id: "activity", label: "Activity" },
    { id: "edit", label: "Edit" },
    { id: "danger", label: "Danger" },
  ];

  const stats: { label: string; value: string; hint?: string; href?: string; alert?: boolean }[] = [
    booking
      ? { label: "Bookings, 30 days", value: String(summary.bookings30d), href: vendorTabHref(vendor.id, "orders") }
      : { label: "App orders, 30 days", value: String(summary.shopOrders30d), href: vendorTabHref(vendor.id, "orders") },
    ...(booking ? [] : [{ label: "Active plans", value: String(summary.activePlans) }]),
    { label: info.nouns.customers, value: String(summary.households), href: vendorTabHref(vendor.id, "households") },
    { label: "Sales, 30 days", value: formatINR(summary.sales30dPaise), hint: booking ? "Completed sessions" : "Delivered orders and plan deliveries" },
    {
      label: "Payout available",
      value: formatINR(summary.availablePayoutPaise),
      hint: summary.requestedPayoutPaise > 0 ? `${formatINR(summary.requestedPayoutPaise)} requested` : undefined,
      href: vendorTabHref(vendor.id, "billing"),
      alert: summary.requestedPayoutPaise > 0,
    },
    { label: "Open tickets", value: String(summary.openTickets), href: summary.openTickets > 0 ? "/admin/tickets?status=open" : undefined, alert: summary.openTickets > 0 },
    {
      label: "Rating",
      value: summary.rating.average == null ? "–" : summary.rating.average.toFixed(1),
      hint: summary.rating.average == null ? "No reviews yet" : `${summary.rating.count} ${summary.rating.count === 1 ? "review" : "reviews"}`,
      href: vendorTabHref(vendor.id, "reviews"),
    },
  ];

  return (
    <div className="space-y-4 p-4 sm:space-y-5 sm:p-6">
      <Link href="/admin/vendors" className="inline-flex min-h-11 items-center gap-1 rounded-control text-sm font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Vendors
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight text-ink">{vendor.name}</h1>
            <VendorStatusPill status={vendor.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {info.label}
            {categoryLabel && categoryLabel !== info.label ? ` · ${categoryLabel}` : ""} · {vendor.area}, {vendor.city} · joined {fmtDate(vendor.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {suspended ? (
            <span className="text-sm text-muted">Storefront and panel are locked while suspended.</span>
          ) : (
            <>
              <Link href={publicHref} target="_blank" className={buttonClass("secondary", "md")}>
                Storefront <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href={`/merchant-panel/${vendor.slug}/today`} target="_blank" className={buttonClass("secondary", "md")}>
                <LifeBuoy className="h-4 w-4" aria-hidden="true" /> Open panel as support
              </Link>
            </>
          )}
          <VendorStatusControls vendorId={vendor.id} status={vendor.status} primaryOnly />
        </div>
      </header>

      <dl className="grid grid-cols-2 overflow-hidden rounded-card border border-line bg-line gap-px sm:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => {
          const body = (
            <>
              <dt className="text-xs text-muted">{s.label}</dt>
              <dd className={cn("mt-1 font-mono text-lg font-bold tabular-nums", s.alert ? "text-warn" : "text-ink")}>{s.value}</dd>
              {s.hint && <dd className="mt-0.5 text-xs text-muted">{s.hint}</dd>}
            </>
          );
          return s.href ? (
            <Link key={s.label} href={s.href} className="flex flex-col bg-surface p-3 transition hover:bg-bg focus-visible:relative focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent sm:p-4">
              {body}
            </Link>
          ) : (
            <div key={s.label} className="flex flex-col bg-surface p-3 sm:p-4">
              {body}
            </div>
          );
        })}
        {/* Fills the last cell when the count is odd, so no grey gap shows through. */}
        <div className={cn("bg-surface", stats.length % 2 === 0 ? "hidden" : "sm:hidden", stats.length % 4 !== 0 && "sm:block", "xl:hidden")} aria-hidden="true" />
      </dl>

      <VendorTabsNav active={tab} tabs={tabs.map((t) => ({ id: t.id, label: t.label, href: vendorTabHref(vendor.id, t.id), danger: t.id === "danger" }))} />

      {tab === "overview" && <OverviewSection data={data} />}
      {tab === "catalogue" && <CatalogueSection vendor={vendor} />}
      {tab === "orders" && <OrdersSection vendor={vendor} />}
      {tab === "households" && <HouseholdsSection vendor={vendor} page={Math.max(1, parseInt(rawPage ?? "1", 10) || 1)} />}
      {tab === "billing" && <BillingSection data={data} />}
      {tab === "team" && <TeamSection vendor={vendor} />}
      {tab === "profile" && <ProfileSection vendor={vendor} />}
      {tab === "reviews" && <ReviewsSection vendor={vendor} />}
      {tab === "activity" && <ActivitySection vendor={vendor} />}
      {tab === "edit" && <EditSection vendor={vendor} />}
      {tab === "danger" && <DangerSection vendor={vendor} />}
    </div>
  );
}
