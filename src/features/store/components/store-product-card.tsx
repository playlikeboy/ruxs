import Link from "next/link";
import { CoverArt } from "@/components/ui/cover-art";
import { storeCoverTheme } from "@/features/store/cover";
import { cn } from "@/components/ui/cn";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import { TONE } from "@/components/app-ui/tone";
import type { StoreProductCard as Product, StoreStock } from "@/features/store/types";
import { AddToBagButton } from "./add-to-bag-button";
import { WishlistButton } from "./wishlist-button";

const t = TONE.kids;

/** Stock as word plus colour, only when it matters ("Out of stock", "Only 3 left"). */
export function StockPill({ stock }: { stock: StoreStock }) {
  if (stock.maxQty <= 0) return <Pill tone="bad">Out of stock</Pill>;
  if (stock.kind === "low") return <Pill tone="warn">{stock.label}</Pill>;
  return null;
}

/** "3–8 yrs" -> "Ages 3–8", "4+ yrs" -> "Ages 4+"; "All ages" stays as it is. */
export function ageMeta(label: string): string {
  return /age/i.test(label) ? label : `Ages ${label.replace(/\s*yrs?$/i, "")}`;
}

/** Product photo, or drawn art picked from `category` then `hint` (the name) when none was uploaded. */
export function StoreProductImage({ src, alt, hint, category, className }: { src: string | null; alt: string; hint?: string; category?: string; className?: string }) {
  if (!src) return <CoverArt theme={storeCoverTheme(category, hint)} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded image host
    <img src={src} alt={alt} loading="lazy" decoding="async" className={cn("object-cover", className)} />
  );
}

/**
 * The Store's product tile. Same anatomy and classes as the kit's MediaCard
 * (square media, one stock pill, 2-line title, one meta line, price), plus a
 * full-width Add / stepper row under the price: MediaCard's price-and-action
 * row is too narrow at 173px for the stepper. The whole tile links to the
 * product; Add and the heart sit above the link.
 * Pass `wishlisted` to show the heart (the wishlist page does).
 */
export function StoreProductCard({
  product,
  wishlisted,
  refreshOnWishlistChange,
}: {
  product: Product;
  wishlisted?: boolean;
  /** Wishlist page: reload after a change so removed products drop off. */
  refreshOnWishlistChange?: boolean;
}) {
  const href = `/app/kids/shop/p/${product.slug}`;
  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden border transition-colors duration-150",
        t.radius,
        t.surface,
        t.border,
        t.hoverBorder,
        t.focusWithin,
        "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2"
      )}
    >
      <div className={cn("relative aspect-square overflow-hidden", t.skeleton)}>
        <StoreProductImage src={product.image} alt="" category={product.categoryId} hint={product.name} className="h-full w-full" />
        {product.stock.maxQty <= 0 || product.stock.kind === "low" ? (
          <span className={cn("absolute left-2 top-2 inline-flex rounded-full bg-white ring-2 ring-white", wishlisted !== undefined ? "max-w-[calc(100%-3.5rem)]" : "max-w-[calc(100%-1rem)]")}>
            <StockPill stock={product.stock} />
          </span>
        ) : null}
        {wishlisted !== undefined && (
          <WishlistButton
            productId={product.id}
            name={product.name}
            wishlisted={wishlisted}
            refreshOnChange={refreshOnWishlistChange}
            className="absolute right-1.5 top-1.5 z-10 bg-white"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h3 className={cn("line-clamp-2 text-ui-body font-semibold", t.ink, t.heading)}>
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {product.name}
          </Link>
        </h3>
        <p className={cn("mt-0.5 truncate text-ui-caption", t.muted)}>{ageMeta(product.ageLabel)}</p>
        <PriceTag paise={product.pricePaise} mrpPaise={product.mrpPaise} tone="kids" className="mt-auto pt-2" />
        <div className="relative z-10 pt-3">
          <AddToBagButton
            item={{
              productId: product.id,
              slug: product.slug,
              name: product.name,
              image: product.image,
              unitPricePaise: product.pricePaise,
              maxQty: product.stock.maxQty,
            }}
          />
        </div>
      </div>
    </article>
  );
}
