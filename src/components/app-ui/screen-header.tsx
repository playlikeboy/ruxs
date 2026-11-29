import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { RuxsMark } from "@/components/marketing/ruxs-mark";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type ScreenHeaderProps = {
  title: string;
  /** One short line under the title (bar: 13px; large: 15px). Optional. */
  subtitle?: string;
  /** Back link target. Shown only on the "bar" size. */
  back?: string;
  /** Accessible name for the back link, e.g. "Back to Account". */
  backLabel?: string;
  /** At most two IconButton/IconLink controls. */
  action?: ReactNode;
  tone?: AppTone;
  /**
   * "bar": sticky 56px bar with back and a 17px title (every screen below a tab root).
   * "large": 22px title for a tab root (Store, Bag, Account); scrolls away.
   */
  size?: "bar" | "large";
  /** "span" when the page body owns the h1 (a product or class detail). */
  titleAs?: "h1" | "span";
  /** Set when the header sits inside a px-4 container, so it still spans edge to edge. */
  bleed?: boolean;
  className?: string;
};

/** The one header a household screen has: title, optional back, optional actions. */
export function ScreenHeader({
  title,
  subtitle,
  back,
  backLabel = "Back",
  action,
  tone = "daily",
  size = "bar",
  titleAs = "h1",
  bleed = false,
  className,
}: ScreenHeaderProps) {
  const t = TONE[tone];
  const Title = titleAs;

  if (size === "large") {
    return (
      <header className={cn("flex items-end justify-between gap-3 pb-2 pt-[calc(1.25rem+env(safe-area-inset-top))]", bleed ? "px-0" : "px-4", className)}>
        <div className="min-w-0">
          <Title className={cn("block text-ui-heading [text-wrap:balance]", t.ink, t.heading, tone === "kids" && "font-semibold")}>{title}</Title>
          {subtitle && <p className={cn("mt-0.5 text-ui-body", t.muted)}>{subtitle}</p>}
        </div>
        {action && <div className="-mr-2 flex shrink-0 items-center">{action}</div>}
      </header>
    );
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex min-h-14 items-center gap-1 border-b px-1 pt-[env(safe-area-inset-top)]",
        t.bar,
        bleed && "-mx-4",
        className
      )}
    >
      {back ? (
        <Link
          href={back}
          aria-label={backLabel}
          className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150", t.ink, t.hover, t.focus)}
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </Link>
      ) : (
        <span className="w-3 shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1 py-2">
        <Title className={cn("block truncate text-ui-title", t.ink, t.heading)}>{title}</Title>
        {subtitle && <p className={cn("truncate text-ui-caption", t.muted)}>{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center pr-1">{action}</div>}
    </header>
  );
}

/**
 * The Explore header: RUXs mark on the left, one trailing control (the location
 * chip), and an optional search field under it. Only the Explore hub uses it.
 */
export function BrandHeader({ trailing, search, title = "Explore" }: { trailing?: ReactNode; search?: ReactNode; title?: string }) {
  return (
    <header className="space-y-3 px-4 pb-1 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <h1 className="sr-only">{title}</h1>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Link
          href="/app"
          aria-label="RUXs home"
          className="inline-flex min-h-11 items-center gap-2 rounded-ui-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <RuxsMark className="h-9 w-9 shrink-0" aria-hidden="true" />
          <span className="text-[19px] font-extrabold tracking-[-0.03em] text-brand-deep">RUXs</span>
        </Link>
        {trailing && <div className="min-w-0 shrink">{trailing}</div>}
      </div>
      {search}
    </header>
  );
}
