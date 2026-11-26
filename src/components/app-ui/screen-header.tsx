import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type ScreenHeaderProps = {
  title: string;
  /** Back link target. Shown only on the "bar" size. */
  back?: string;
  /** Accessible name for the back link, e.g. "Back to Account". */
  backLabel?: string;
  /** At most one or two icon buttons/links, each 44px with an aria-label. */
  action?: ReactNode;
  tone?: AppTone;
  /**
   * "bar": sticky 56px bar with back, 17px title (detail and sub screens).
   * "large": 22px title for a tab root (Explore, Store, Cart, Account); not sticky.
   */
  size?: "bar" | "large";
  /** Set when the header sits inside a px-4 container, so it still spans edge to edge. */
  bleed?: boolean;
  className?: string;
};

/** The one header a household screen has: title, optional back, optional action. */
export function ScreenHeader({ title, back, backLabel = "Back", action, tone = "daily", size = "bar", bleed = false, className }: ScreenHeaderProps) {
  const t = TONE[tone];

  if (size === "large") {
    return (
      <header
        className={cn(
          "flex min-h-14 items-end justify-between gap-3 pb-2 pt-[calc(1rem+env(safe-area-inset-top))]",
          bleed ? "px-0" : "px-4",
          className
        )}
      >
        <h1 className={cn("min-w-0 text-[22px] font-bold leading-tight tracking-[-0.02em] [text-wrap:balance]", t.ink, t.heading)}>{title}</h1>
        {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
      </header>
    );
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex min-h-14 items-center gap-1 border-b px-2 pt-[env(safe-area-inset-top)]",
        t.bar,
        bleed && "-mx-4",
        className
      )}
    >
      {back ? (
        <Link
          href={back}
          aria-label={backLabel}
          className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors", t.ink, t.hover, t.focus)}
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </Link>
      ) : (
        <span className="w-2 shrink-0" aria-hidden="true" />
      )}
      <h1 className={cn("min-w-0 flex-1 truncate py-2 text-[17px] font-semibold leading-tight", t.ink, t.heading)}>{title}</h1>
      {action && <div className="flex shrink-0 items-center gap-1 pr-1">{action}</div>}
    </header>
  );
}
