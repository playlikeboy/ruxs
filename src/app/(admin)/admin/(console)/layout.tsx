import Link from "next/link";
import { RuxsMark } from "@/components/marketing/ruxs-mark";
import { ExternalLink, Plus, Search, Store, Home } from "lucide-react";
import { UserNav } from "@/components/auth/user-nav";
import { requireAdmin } from "@/lib/auth/session";
import { getAdminBadges } from "@/features/admin/queries";
import { AdminMobileNav, AdminSidebarNav } from "@/features/admin/components/admin-tabs";

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2.5 group">
      <RuxsMark className="h-9 w-9 shrink-0" aria-hidden="true" />
      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-sm tracking-tight text-ink group-hover:text-accent transition">
            RUXs
          </span>
          <span className="rounded-[4px] bg-accent/15 px-1 py-px text-[10px] font-bold uppercase tracking-wider text-accent">
            Console
          </span>
        </div>
        <span className="block text-[11px] font-medium text-muted">
          Platform administration
        </span>
      </div>
    </Link>
  );
}

export default async function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const b = await getAdminBadges();
  const badges = {
    "/admin/vendors": b.pendingVendors,
    "/admin/payouts": b.openPayouts + b.refunds,
    "/admin/applications": b.newApplications,
    "/admin/tickets": b.openTickets,
  };

  return (
    <div className="min-h-dvh bg-bg text-ink antialiased">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-2xs"
      >
        Skip to content
      </a>
      {/* Desktop Fixed Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="border-b border-line px-5 py-4">
          <Brand />
        </div>

        {/* Navigation links */}
        <div className="flex-1 overflow-y-auto">
          <AdminSidebarNav badges={badges} />
        </div>

        {/* Sidebar Footer Shortcuts */}
        <div className="border-t border-line p-3 space-y-1">
          <Link
            href="/merchant-panel"
            target="_blank"
            className="flex h-9 items-center justify-between rounded-control px-3 text-xs font-medium text-muted transition hover:bg-bg hover:text-ink"
          >
            <span className="flex items-center gap-2">
              <Store className="h-3.5 w-3.5" aria-hidden="true" /> Merchant panel
              <span className="sr-only">(opens in a new tab)</span>
            </span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>

          <Link
            href="/app"
            target="_blank"
            className="flex h-9 items-center justify-between rounded-control px-3 text-xs font-medium text-muted transition hover:bg-bg hover:text-ink"
          >
            <span className="flex items-center gap-2">
              <Home className="h-3.5 w-3.5" aria-hidden="true" /> Household app
              <span className="sr-only">(opens in a new tab)</span>
            </span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:h-16">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <AdminMobileNav badges={badges} />
            </div>

            {/* Quick search: stores, households, orders, bookings and tickets by name, phone or number. */}
            <form action="/admin/search" role="search" className="relative hidden min-w-0 max-w-md flex-1 md:block">
              <label htmlFor="admin-quick-search" className="sr-only">
                Search stores, households, orders, bookings and tickets
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                id="admin-quick-search"
                type="search"
                name="q"
                required
                minLength={2}
                maxLength={80}
                placeholder="Search stores, households, order numbers"
                className="h-10 w-full rounded-control border border-line bg-bg pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </form>

            <div className="flex items-center gap-2">
              <Link
                href="/admin/search"
                aria-label="Search"
                className="flex h-11 w-11 items-center justify-center rounded-control border border-line bg-surface text-ink transition hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:hidden"
              >
                <Search className="h-5 w-5" aria-hidden="true" />
              </Link>
              <Link
                href="/admin/vendors/new"
                className="hidden h-10 items-center gap-1.5 rounded-control bg-accent px-3 text-sm font-semibold text-white transition hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:flex"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New store</span>
              </Link>
              <UserNav />
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main id="admin-main" tabIndex={-1} className="mx-auto max-w-7xl overflow-x-clip pb-16 focus:outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
