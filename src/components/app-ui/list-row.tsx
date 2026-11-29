import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/** A card holding ListRows separated by hairlines. Never nest it in another card. */
export function ListGroup({ label, tone = "daily", className, children }: { label?: string; tone?: AppTone; className?: string; children: ReactNode }) {
  const t = TONE[tone];
  return (
    <ul role="list" aria-label={label} className={cn("divide-y overflow-hidden border", t.radius, t.surface, t.border, t.divide, className)}>
      {children}
    </ul>
  );
}

type ListRowProps = {
  title: string;
  /** One short line. Leave it out rather than repeat the title. */
  sub?: string;
  href?: string;
  /** Lucide icon in a 40px well. Use `media` instead for a thumbnail. */
  icon?: LucideIcon;
  /** 40-56px thumbnail (Thumb). Ignored when `icon` is set. */
  media?: ReactNode;
  /**
   * A status Pill shown on the sub line, so a long title never truncates to fit it.
   * Prefer this over `trailing` for order, booking and ticket status.
   */
  status?: ReactNode;
  /** Right side: a price, a count, or one small control. Keep it to one thing. */
  trailing?: ReactNode;
  /** Defaults to true for links. */
  chevron?: boolean;
  /** "danger" for Sign out / Cancel rows. */
  intent?: "default" | "danger";
  tone?: AppTone;
};

/** One row of a ListGroup: icon, title, one sub line, trailing value, chevron. 56px minimum. */
export function ListRow({ title, sub, status, href, icon: Icon, media, trailing, chevron, intent = "default", tone = "daily" }: ListRowProps) {
  const t = TONE[tone];
  const showChevron = chevron ?? Boolean(href);
  const danger = intent === "danger";
  const body = (
    <>
      {Icon ? (
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control", danger ? "bg-bad/10 text-bad" : t.iconWell)} aria-hidden="true">
          <Icon className="h-5 w-5" strokeWidth={1.9} />
        </span>
      ) : (
        media && <span className="shrink-0 overflow-hidden rounded-ui-control">{media}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-ui-body font-semibold", danger ? "text-bad" : t.ink)}>{title}</span>
        {status ? (
          <span className="mt-1 flex min-w-0 items-center gap-2">
            <span className="shrink-0">{status}</span>
            {sub && <span className={cn("min-w-0 truncate text-ui-caption", t.muted)}>{sub}</span>}
          </span>
        ) : (
          sub && <span className={cn("block truncate text-ui-caption", t.muted)}>{sub}</span>
        )}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
      {showChevron && <ChevronRight className={cn("h-5 w-5 shrink-0", t.chevron)} aria-hidden="true" />}
    </>
  );
  const row = "flex min-h-14 items-center gap-3 px-4 py-3";
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(row, "transition-colors duration-150", t.hover, t.focusInset)}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}
