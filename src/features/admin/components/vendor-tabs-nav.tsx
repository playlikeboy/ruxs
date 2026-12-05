"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { cn } from "@/components/ui/cn";

/** The vendor page's section tabs. On a phone the row scrolls sideways, so the open tab is brought into view. */
export function VendorTabsNav({ tabs, active }: { tabs: { id: string; label: string; href: string; danger?: boolean }[]; active: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !link) return;
    // Scroll only the tab row, never the page.
    nav.scrollTo({ left: link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2 });
  }, [active]);

  return (
    <nav ref={ref} aria-label="Vendor sections" className="relative -mx-4 overflow-x-auto border-b border-line px-4 [contain:inline-size] [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => {
          const current = t.id === active;
          return (
            <li key={t.id}>
              <Link
                href={t.href}
                scroll={false}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                  current ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
                  t.danger && !current && "text-bad/80 hover:text-bad"
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
