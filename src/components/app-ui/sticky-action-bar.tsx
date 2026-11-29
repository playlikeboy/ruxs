import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/**
 * The screen's one primary action, pinned above the tab bar. The templates add
 * the bottom padding that keeps the last content clear of it. Children: a
 * summary on the left (ActionSummary) and one button on the right, or one
 * full-width (block) button.
 *
 * `overTabBar={false}` pins it to the very bottom, for screens without tabs.
 */
export function StickyActionBar({ children, tone = "daily", overTabBar = true, className }: { children: ReactNode; tone?: AppTone; overTabBar?: boolean; className?: string }) {
  const t = TONE[tone];
  return (
    <div
      className={cn(
        "fixed inset-x-0 z-30 mx-auto max-w-md border-t px-4 py-3",
        overTabBar ? "bottom-[calc(4rem+env(safe-area-inset-bottom))]" : "bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
        t.bar,
        className
      )}
    >
      <div className="flex items-center gap-3">{children}</div>
    </div>
  );
}

/** Left side of a StickyActionBar: a caption ("2 items") over the amount. */
export function ActionSummary({ caption, value, tone = "daily" }: { caption: string; value: ReactNode; tone?: AppTone }) {
  const t = TONE[tone];
  return (
    <div className="min-w-0 flex-1">
      <p className={cn("truncate text-ui-caption", t.muted)}>{caption}</p>
      <p className={cn("truncate text-ui-title font-bold tabular-nums", t.ink)}>{value}</p>
    </div>
  );
}
