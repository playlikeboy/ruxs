"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Module, VendorType } from "@/core/vendor-types";
import { vendorTabs, type Role } from "./vendor-nav-items";
import { MODULE_ICON } from "./vendor-icons";

export function VendorBottomNav({
  slug,
  badges = {},
  vendorType,
  role,
}: {
  slug: string;
  badges?: Partial<Record<Module, number>>;
  vendorType: VendorType;
  role: Role;
}) {
  const pathname = usePathname();
  const base = "/merchant-panel/" + slug;
  const main = vendorTabs(vendorType, role);
  const tabs = [...main, { module: "more" as const, label: "More" }];
  // Tools opened from More (Settings, Bills…) keep More highlighted so the phone user knows where they are.
  const onMainTab = main.some((t) => pathname.startsWith(base + "/" + t.module));
  const cols = ["", "grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-4", "grid-cols-5"][tabs.length] ?? "grid-cols-5";

  return (
    <nav aria-label="Merchant navigation" className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <ul className={"grid h-16 " + cols}>
        {tabs.map((tab) => {
          const href = base + "/" + tab.module;
          const isActive = tab.module === "more" ? !onMainTab && pathname.startsWith(base + "/") : pathname.startsWith(href);
          const Icon = MODULE_ICON[tab.module];
          const badge = badges[tab.module] ?? 0;
          return (
            <li key={tab.module}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={"relative flex h-full flex-col items-center justify-center gap-1 text-[11px] transition-colors " + (isActive ? "font-semibold text-accent" : "text-muted hover:text-ink")}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.3 : 1.8} aria-hidden="true" />
                <span className="max-w-full truncate px-1">{tab.label}</span>
                {badge ? (
                  <>
                    <span aria-hidden="true" className="absolute right-[calc(50%-20px)] top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white tabular-nums">
                      {badge}
                    </span>
                    <span className="sr-only">, {badge} waiting</span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
