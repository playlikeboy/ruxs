import { AppIcon } from "@/components/ui/app-icon";
import Link from "next/link";
import { requireVendorAccess } from "@/lib/auth/session";
import { VendorBottomNav } from "@/components/nav/vendor-bottom-nav";
import { VendorSidebar } from "@/components/nav/vendor-sidebar";
import { UserNav } from "@/components/auth/user-nav";
import { countOpenShopOrders } from "@/features/shop-orders/queries";
import { countKidsRequests } from "@/features/kids/provider-calendar";
import { MerchantPulse } from "@/features/notifications/components/merchant-pulse";
import { VENDOR_TYPE_INFO, canUseModule, isKidsVendorType, toVendorType } from "@/core/vendor-types";

export default async function VendorLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ vendor: string }>;
}) {
  const { vendor: slug } = await params;
  const access = await requireVendorAccess(slug);
  const vendorType = toVendorType(access.vendor.vendorType, access.vendor.businessType);
  const [newOrders, requests] = await Promise.all([
    canUseModule(vendorType, "orders") ? countOpenShopOrders(access.vendorId) : 0,
    isKidsVendorType(vendorType) ? countKidsRequests(access.vendorId) : 0,
  ]);
  const badges = { orders: newOrders, bookings: requests };
  const info = VENDOR_TYPE_INFO[vendorType];

  return (
    <div className="min-h-dvh bg-bg">
      <VendorSidebar
        slug={slug}
        storeName={access.vendor.name}
        area={access.vendor.area}
        role={access.role}
        acceptingOrders={access.vendor.acceptingOrders}
        badges={badges}
        vendorType={vendorType}
      />

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-16">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bg text-accent ring-1 ring-line" aria-hidden="true">
                <AppIcon name={vendorType} className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <Link href={"/merchant-panel/" + slug + "/today"} className="block truncate text-[15px] font-semibold leading-tight text-ink">
                  {access.vendor.name}
                </Link>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <span className={"h-2 w-2 rounded-full " + (access.vendor.acceptingOrders ? "bg-good" : "bg-bad")} aria-hidden="true" />
                  {access.vendor.acceptingOrders ? "Taking orders" : "Paused"} · <span className="capitalize">{access.role}</span>
                </p>
              </div>
            </div>

            <div className="hidden items-center gap-3 lg:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-bg text-accent ring-1 ring-line" aria-hidden="true">
                <AppIcon name={vendorType} className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-ink">{access.vendor.name}</span>
                <span className="flex items-center gap-1.5 rounded-full border border-line bg-bg px-2.5 py-0.5 text-xs text-muted">
                  <span className={"h-2 w-2 rounded-full " + (access.vendor.acceptingOrders ? "bg-good" : "bg-bad")} aria-hidden="true" />
                  {access.vendor.acceptingOrders ? "Taking orders" : "Paused"}
                </span>
                <span className="rounded-full bg-peach px-2 py-0.5 text-xs font-semibold capitalize text-accent">
                  {access.role}
                </span>
                <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">{info.label}</span>
                {access.vendor.status === "pending" && <span className="rounded-full bg-butter px-2 py-0.5 text-xs font-semibold text-warn">Under review</span>}
              </div>
            </div>
            <UserNav />
          </div>
        </header>

        {access.viaAdmin && (
          <p role="status" className="border-b border-line bg-butter px-4 py-2 text-center text-xs font-medium text-warn">
            Admin view of {access.vendor.name}. Anything you change here changes the live store.{" "}
            <Link href={`/admin/vendors/${access.vendorId}`} className="font-semibold underline">Back to admin</Link>
          </p>
        )}
        {/* The (app) layout already provides the <main> landmark; this is its content column. */}
        <div className="mx-auto max-w-6xl pb-[calc(5rem+env(safe-area-inset-bottom))] lg:px-2 lg:pb-12">{children}</div>
      </div>

      <div className="lg:hidden">
        <VendorBottomNav slug={slug} badges={badges} vendorType={vendorType} role={access.role} />
      </div>
      <MerchantPulse slug={slug} initial={{ orders: newOrders, requests }} />
    </div>
  );
}
