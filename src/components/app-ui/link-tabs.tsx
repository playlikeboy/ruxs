import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type LinkTabsProps = {
  /** Accessible name of the tab set, e.g. "Order type". */
  label: string;
  items: { key: string; label: string; href: string; count?: number }[];
  active: string;
  tone?: AppTone;
  className?: string;
};

/**
 * Two or three sibling views shown as one segmented control (Upcoming | Past).
 * Each option is a real link, so it works without JS; the current one has aria-current.
 */
export function LinkTabs({ label, items, active, tone = "daily", className }: LinkTabsProps) {
  const t = TONE[tone];
  return (
    <nav aria-label={label} className={className}>
      <ul role="list" className={cn("flex gap-1 p-1", tone === "kids" ? "rounded-full" : "rounded-ui-control", t.sunken)}>
        {items.map((item) => {
          const on = item.key === active;
          return (
            <li key={item.key} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-1.5 truncate px-2 text-ui-body font-semibold transition-colors duration-150",
                  tone === "kids" ? "rounded-full" : "rounded-[9px]",
                  t.focus,
                  on ? cn(t.surface, t.ink, "shadow-ui-raised") : cn(t.muted, t.hoverInk)
                )}
              >
                <span className="truncate">{item.label}</span>
                {item.count != null && item.count > 0 && <span className={cn("text-ui-caption tabular-nums", on ? t.muted : "")}>{item.count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
