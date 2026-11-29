import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type Chip = { key: string; label: string; href: string; icon?: LucideIcon };

/**
 * Filter chips for a Catalog: one row that scrolls sideways, each chip a real
 * link (works without JS), the active one filled. Use for categories, topics and
 * sort; use AgeLinks for the four age brackets and LinkTabs for 2-3 views.
 */
export function ChipLinks({ label, items, active, tone = "daily", className }: { label: string; items: Chip[]; active: string | null; tone?: AppTone; className?: string }) {
  const t = TONE[tone];
  return (
    <nav aria-label={label} className={className}>
      <ul role="list" className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((c) => {
          const on = c.key === active;
          const Icon = c.icon;
          return (
            <li key={c.key} className="shrink-0">
              <Link
                href={c.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-ui-body font-semibold transition-colors duration-150",
                  t.focus,
                  on ? t.selected : cn(t.surface, t.border, t.ink, t.hoverBorder)
                )}
              >
                {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
                {c.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
