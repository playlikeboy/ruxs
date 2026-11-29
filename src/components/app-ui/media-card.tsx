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
  /** A control outside the link (Add, wishlist). It must have its own accessible name. */
  action?: ReactNode;
  aspect?: keyof typeof ASPECT;
  /**
   * "tile": media on top (rails and 2-up grids).
   * "row": 96px media on the left, text on the right (one-column lists of classes, stores).
   */
  layout?: "tile" | "row";
  tone?: AppTone;
  className?: string;
};

function Media({ image, cover, className }: { image?: string | null; cover?: ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden", className)}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- merchant and admin uploads come from an external image host
        <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        cover && <div className="h-full w-full [&>*]:h-full [&>*]:w-full">{cover}</div>
      )}
    </div>
  );
}

/**
 * The one content card: image or cover, title, one meta line, price. The whole
 * card is one link (stretched over it); `action` sits above the link so it stays
 * separately tappable. Flat: a hairline border, no shadow.
 */
export function MediaCard({ href, title, meta, pricePaise, mrpPaise, priceUnit, image, cover, pill, action, aspect = "wide", layout = "tile", tone = "daily", className }: MediaCardProps) {
  const t = TONE[tone];
  const shell = cn(
    "group relative overflow-hidden border transition-colors duration-150",
    t.hoverBorder,
    t.radius,
    t.surface,
    t.border,
    t.focusWithin,
    "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2",
    className
  );
  const titleLink = (
    <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
      {title}
    </Link>
  );
  const price = pricePaise != null ? <PriceTag paise={pricePaise} mrpPaise={mrpPaise} unit={priceUnit} tone={tone} /> : <span />;

  if (layout === "row") {
    return (
      <article className={cn(shell, "flex gap-3 p-3")}>
        <Media image={image} cover={cover} className={cn("h-24 w-24 shrink-0 rounded-ui-control", t.skeleton)} />
        <div className="flex min-w-0 flex-1 flex-col">
          {pill && <span className="mb-1 max-w-full">{pill}</span>}
          <h3 className={cn("line-clamp-2 text-ui-body font-semibold", t.ink, t.heading)}>{titleLink}</h3>
          {meta && <p className={cn("mt-0.5 truncate text-ui-caption", t.muted)}>{meta}</p>}
          {(pricePaise != null || action) && (
            <div className="mt-auto flex items-end justify-between gap-2 pt-2">
              {price}
              {action && <div className="relative z-10 shrink-0">{action}</div>}
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <article className={cn(shell, "flex h-full flex-col")}>
      <div className="relative">
        <Media image={image} cover={cover} className={cn("w-full", ASPECT[aspect], t.skeleton)} />
        {pill && <span className="absolute left-2 top-2 inline-flex max-w-[calc(100%-1rem)] rounded-full bg-white ring-2 ring-white">{pill}</span>}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h3 className={cn("line-clamp-2 text-ui-body font-semibold", t.ink, t.heading)}>{titleLink}</h3>
        {meta && <p className={cn("mt-0.5 truncate text-ui-caption", t.muted)}>{meta}</p>}
        {(pricePaise != null || action) && (
          <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            {price}
            {action && <div className="relative z-10 shrink-0">{action}</div>}
          </div>
        )}
      </div>
    </article>
  );
}

/** A two-column grid of tiles (Catalog results). Three columns from 640px. */
export function CardGrid({ label, children, className }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <ul role="list" aria-label={label} className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", className)}>
      {children}
    </ul>
  );
}

/** A one-column list of row cards. */
export function CardList({ label, children, className }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <ul role="list" aria-label={label} className={cn("space-y-3", className)}>
      {children}
    </ul>
  );
}
