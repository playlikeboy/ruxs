"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  ChartColumn,
  ClipboardList,
  Inbox,
  GalleryHorizontal,
  History,
  LayoutDashboard,
  Menu,
  Receipt,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";

interface TabItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Label for the flat mobile tab bar, where the group title isn't shown. */
  mobileLabel?: string;
}

interface NavGroup {
  title: string;
  items: TabItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Marketplace",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/admin/analytics", label: "Analytics", icon: ChartColumn },
      { href: "/admin/applications", label: "Applications", icon: Inbox },
      { href: "/admin/vendors", label: "Vendors", icon: Store },
      { href: "/admin/orders", label: "Orders", icon: ClipboardList },
      { href: "/admin/bookings", label: "Bookings", icon: CalendarClock },
      { href: "/admin/households", label: "Households", icon: Users },
      // RUXs Store has its own back office at /seller-portal (same admins).
      { href: "/seller-portal", label: "Seller portal", icon: ShoppingBag },
    ],
  },
  {
    title: "Finance & accounts",
    items: [
      { href: "/admin/invoices", label: "Invoices", icon: Receipt },
      { href: "/admin/payouts", label: "Payouts & refunds", icon: Wallet },
    ],
  },
  {
    title: "Platform & safety",
    items: [
      { href: "/admin/banners", label: "Home slides", icon: GalleryHorizontal },
      { href: "/admin/kids", label: "Kids Zone", icon: Sparkles },
      { href: "/admin/tickets", label: "Tickets & disputes", icon: ShieldAlert },
      { href: "/admin/activity", label: "Activity log", icon: History },
      { href: "/admin/settings", label: "Platform settings", icon: Settings },
    ],
  },
];

const ALL_TABS: TabItem[] = NAV_GROUPS.flatMap((g) => g.items);

function useActive() {
  const pathname = usePathname();
  // "/admin/orders" is active on "/admin/orders/123" but not on a sibling like "/admin/orders-archive".
  return (t: TabItem) => (t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(t.href + "/"));
}

/** Desktop: Grouped vertical sidebar with clean Operate-mode hierarchy. */
export function AdminSidebarNav({ badges }: { badges: Record<string, number> }) {
  const isActive = useActive();

  return (
    <nav aria-label="Admin console navigation" className="space-y-6 px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
            {group.title}
          </p>
          <div className="space-y-0.5">
            {group.items.map((t) => {
              const active = isActive(t);
              const Icon = t.icon;
              const badge = badges[t.href] ?? 0;

              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    "flex h-9 items-center gap-2.5 rounded-[10px] px-3 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
                    (active
                      ? "bg-ink font-bold text-white shadow-xs"
                      : "text-muted font-medium hover:bg-bg hover:text-ink")
                  }
                >
                  <Icon
                    className={
                      "h-4 w-4 shrink-0 transition-colors " +
                      (active ? "text-accent" : "text-muted")
                    }
                    strokeWidth={active ? 2.2 : 1.8}
                    aria-hidden="true"
                  />
                  <span className="flex-1 truncate">{t.label}</span>
                  {badge > 0 && (
                    <span
                      className={
                        "flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums " +
                        (active ? "bg-accent text-white" : "bg-accent/15 text-accent")
                      }
                    >
                      {badge}
                      <span className="sr-only"> need attention</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/**
 * Phone and tablet: a menu button that opens every section, grouped, in a sheet.
 * Built on the native <dialog>: focus moves in, Tab stays inside, Escape closes.
 */
export function AdminMobileNav({ badges }: { badges: Record<string, number> }) {
  const isActive = useActive();
  const pathname = usePathname();
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const waiting = Object.values(badges).reduce((a, b) => a + b, 0);
  const current = ALL_TABS.find((t) => isActive(t));

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  // Close after a navigation, including back/forward.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative inline-flex h-11 items-center gap-2 rounded-control border border-line bg-surface px-3 text-sm font-semibold text-ink transition hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
        <span className="max-w-[9rem] truncate">{current?.mobileLabel ?? current?.label ?? "Menu"}</span>
        {waiting > 0 && (
          <span className="rounded-full bg-accent px-1.5 text-[11px] font-bold tabular-nums text-white">
            {waiting}
            <span className="sr-only"> items need attention</span>
          </span>
        )}
      </button>

      <dialog
        ref={ref}
        aria-label="Admin sections"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          // A click on the backdrop lands on the <dialog> element itself.
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="m-0 h-dvh max-h-none w-[min(20rem,88vw)] max-w-none border-r border-line bg-surface p-0 text-ink backdrop:bg-ink/50"
      >
        {open && (
          <div className="flex h-full flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold text-ink">Admin console</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="flex h-11 w-11 items-center justify-center rounded-control text-muted transition hover:bg-bg hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Admin sections" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
              {NAV_GROUPS.map((group) => (
                <div key={group.title} className="space-y-1">
                  <p className="px-3 text-xs font-semibold text-muted">{group.title}</p>
                  {group.items.map((t) => {
                    const active = isActive(t);
                    const Icon = t.icon;
                    const badge = badges[t.href] ?? 0;
                    return (
                      <Link
                        key={t.href}
                        href={t.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={
                          "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent " +
                          (active ? "bg-ink font-semibold text-white" : "font-medium text-ink hover:bg-bg")
                        }
                      >
                        <Icon className={"h-[18px] w-[18px] shrink-0 " + (active ? "text-white" : "text-muted")} aria-hidden="true" />
                        <span className="flex-1 truncate">{t.label}</span>
                        {badge > 0 && (
                          <span className={"rounded-full px-1.5 text-[11px] font-bold tabular-nums " + (active ? "bg-white text-ink" : "bg-accent text-white")}>
                            {badge}
                            <span className="sr-only"> need attention</span>
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>
        )}
      </dialog>
    </>
  );
}
