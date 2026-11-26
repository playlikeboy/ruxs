import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/** A white card holding ListRows separated by hairlines. Never nest it in another card. */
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
  /** 40-56px thumbnail (CoverArt, image). Ignored when `icon` is set. */
  media?: ReactNode;
  /** Right side: a Pill, a price, a count. Keep it to one thing. */
  trailing?: ReactNode;
  /** Defaults to true for links. */
  chevron?: boolean;
  tone?: AppTone;
};

/** One row of a ListGroup: icon, title, one sub line, trailing value, chevron. 56px minimum. */
export function ListRow({ title, sub, href, icon: Icon, media, trailing, chevron, tone = "daily" }: ListRowProps) {
  const t = TONE[tone];
  const showChevron = chevron ?? Boolean(href);
  const body = (
    <>
      {Icon ? (
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-control", t.iconWell)} aria-hidden="true">
          <Icon className="h-5 w-5" />
        </span>
      ) : (
        media && <span className="shrink-0 overflow-hidden rounded-control">{media}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[15px] font-semibold leading-snug", t.ink)}>{title}</span>
        {sub && <span className={cn("block truncate text-[13px] leading-snug", t.muted)}>{sub}</span>}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
      {showChevron && <ChevronRight className={cn("h-5 w-5 shrink-0", t.chevron)} aria-hidden="true" />}
    </>
  );
  const row = "flex min-h-14 items-center gap-3 px-4 py-3";
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(row, "transition-colors", t.hover, t.focusInset)}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}
