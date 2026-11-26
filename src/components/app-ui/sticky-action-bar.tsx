import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/**
 * The screen's one primary action, pinned above the tab bar. Give the page
 * `pb-28` so the last content clears it. Typical children: a price summary on
 * the left and one button (actionClass) on the right, or one full-width button.
 */
export function StickyActionBar({ children, tone = "daily", className }: { children: ReactNode; tone?: AppTone; className?: string }) {
  const t = TONE[tone];
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md border-t px-4 py-3",
        t.bar,
        className
      )}
    >
      <div className="flex items-center gap-3">{children}</div>
    </div>
  );
}
