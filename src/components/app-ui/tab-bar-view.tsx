import Link from "next/link";
import { Compass, ShoppingBag, Store, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";

export type AppTabKey = "explore" | "store" | "bag" | "account";

export const APP_TABS: { key: AppTabKey; href: string; label: string; icon: LucideIcon }[] = [
  { key: "explore", href: "/app", label: "Explore", icon: Compass },
  { key: "store", href: "/app/kids/shop", label: "Store", icon: Store },
  { key: "bag", href: "/app/cart", label: "Bag", icon: ShoppingBag },
  { key: "account", href: "/app/account", label: "Account", icon: UserRound },
];

/**
 * The bottom tab bar, drawn from props only (no hooks), so the client TabBar
 * decides `active` from the pathname and `bagCount` from both bags (local cart
 * + RUXs Store bag) and renders this. 64px + safe area; 12px labels; the active
 * tab is forest green with a filled pill behind the icon (shape, not just colour).
 */
export function AppTabBarView({ active, bagCount = 0, onNavigate, className }: { active: AppTabKey; bagCount?: number; onNavigate?: () => void; className?: string }) {
  return (
    <nav aria-label="App navigation" className={cn("fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]", className)}>
      <ul role="list" className="grid h-16 grid-cols-4">
        {APP_TABS.map((tab) => {
          const on = tab.key === active;
          const Icon = tab.icon;
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                onClick={onNavigate}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-ui-micro transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
                  on ? "text-brand-deep" : "font-medium text-muted hover:text-ink"
                )}
              >
                <span className={cn("relative flex h-7 w-14 items-center justify-center rounded-full transition-colors duration-150", on && "bg-brand-leaf")}>
                  <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />
                  {tab.key === "bag" && bagCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold leading-none tabular-nums text-white ring-2 ring-surface"
                    >
                      {bagCount > 99 ? "99+" : bagCount}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
                {tab.key === "bag" && bagCount > 0 && (
                  <span className="sr-only">
                    , {bagCount} {bagCount === 1 ? "item" : "items"}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
