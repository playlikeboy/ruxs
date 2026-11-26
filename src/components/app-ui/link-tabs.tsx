import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type LinkTabsProps = {
  /** Accessible name of the tab set, e.g. "Order type". */
  label: string;
  items: { key: string; label: string; href: string }[];
  active: string;
  tone?: AppTone;
  className?: string;
};

/**
 * Two or three sibling screens shown as one (e.g. Deliveries | RUXs Store orders).
 * Each option is a real link, so it works without JS; the current one has aria-current.
 */
export function LinkTabs({ label, items, active, tone = "daily", className }: LinkTabsProps) {
  const t = TONE[tone];
  return (
    <nav aria-label={label} className={className}>
      <ul role="list" className={cn("flex gap-1 rounded-control p-1", tone === "kids" ? "bg-kids-ink/[0.06]" : "bg-app-canvas")}>
        {items.map((item) => {
          const on = item.key === active;
          return (
            <li key={item.key} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center truncate rounded-[10px] px-2 text-[15px] font-semibold transition-colors",
                  t.focus,
                  on ? cn(t.surface, t.ink, "shadow-[0_1px_2px_rgba(32,36,31,0.08)]") : cn(t.muted, t.hoverInk)
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
