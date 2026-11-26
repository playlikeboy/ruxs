import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { PriceTag } from "./price-tag";
import { TONE, type AppTone } from "./tone";

const ASPECT = {
  wide: "aspect-[16/10]",
  square: "aspect-square",
} as const;

type MediaCardProps = {
  href: string;
  title: string;
  /** One line: provider, age range, or "Ages 6-8 · Studio". Never two. */
  meta?: string;
  /** Integer paise. */
  pricePaise?: number;
  mrpPaise?: number | null;
  priceUnit?: string;
  /** Photo URL. When missing, `cover` (e.g. <CoverArt>) is drawn. */
  image?: string | null;
  cover?: ReactNode;
  /** One <Pill> over the image's top-left corner, or nothing. */
  pill?: ReactNode;
  /** A control outside the link (Add, wishlist), bottom-right. It must have its own accessible name. */
  action?: ReactNode;
  aspect?: keyof typeof ASPECT;
  tone?: AppTone;
  className?: string;
};

/**
 * Image or cover, title, one meta line, price. The whole card is one link
 * (stretched over the card); `action` sits above it so it stays separately tappable.
 */
export function MediaCard({ href, title, meta, pricePaise, mrpPaise, priceUnit, image, cover, pill, action, aspect = "wide", tone = "daily", className }: MediaCardProps) {
  const t = TONE[tone];
  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden border transition-colors",
        t.hoverBorder,
        t.radius,
        t.surface,
        t.border,
        tone === "kids" ? "has-[a:focus-visible]:outline-kids-ink" : "has-[a:focus-visible]:outline-accent",
        "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2",
        className
      )}
    >
      <div className={cn("relative w-full overflow-hidden", ASPECT[aspect], t.skeleton)}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- merchant and admin uploads come from an external image host
          <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          cover && <div className="h-full w-full [&>*]:h-full [&>*]:w-full">{cover}</div>
        )}
        {pill && <span className="absolute left-2 top-2 max-w-[calc(100%-1rem)]">{pill}</span>}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h3 className={cn("line-clamp-2 text-[15px] font-semibold leading-snug", t.ink, t.heading)}>
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {title}
          </Link>
        </h3>
        {meta && <p className={cn("mt-0.5 truncate text-[13px]", t.muted)}>{meta}</p>}
        {(pricePaise != null || action) && (
          <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            {pricePaise != null ? <PriceTag paise={pricePaise} mrpPaise={mrpPaise} unit={priceUnit} tone={tone} /> : <span />}
            {action && <div className="relative z-10 shrink-0">{action}</div>}
          </div>
        )}
      </div>
    </article>
  );
}
