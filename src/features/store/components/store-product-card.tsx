import Link from "next/link";
import { CoverArt } from "@/components/ui/cover-art";
import { cn } from "@/components/ui/cn";
import { formatINR } from "@/core/money";
import type { StoreProductCard as Product, StoreStock } from "@/features/store/types";
import { AddToBagButton } from "./add-to-bag-button";
import { Pill } from "@/components/app-ui/pill";
import { WishlistButton } from "./wishlist-button";

/** Stock as word plus colour: "Out of stock", "Only 3 left", "In stock". */
export function StockTag({ stock, className }: { stock: StoreStock; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[13px] font-semibold",
        stock.kind === "out" && "bg-bad/10 text-bad",
        stock.kind === "low" && "bg-kids-sunny/60 text-warn",
        stock.kind === "in" && "bg-kids-mint/70 text-good",
        className
      )}
    >
      {stock.label}
    </span>
  );
}

/** Price, MRP struck through and whole-percent saving. */
export function StorePrice({ pricePaise, mrpPaise, discountPercent, size = "sm" }: { pricePaise: number; mrpPaise: number | null; discountPercent: number; size?: "sm" | "lg" }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={cn("font-bold tabular-nums text-kids-ink", size === "lg" ? "text-[22px]" : "text-[15px]")}>{formatINR(pricePaise)}</span>
      {discountPercent > 0 && mrpPaise != null && (
        <>
          <span className="text-[13px] tabular-nums text-kids-ink/75 line-through">
            <span className="sr-only">MRP </span>
            {formatINR(mrpPaise)}
          </span>
          <span className="text-[13px] font-semibold tabular-nums text-good">{discountPercent}% off</span>
        </>
      )}
    </p>
  );
}

/** Product photo or the drawn kits artwork when none was uploaded. */
export function StoreProductImage({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  if (!src) return <CoverArt theme="kits" className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded image host
    <img src={src} alt={alt} loading="lazy" decoding="async" className={cn("object-cover", className)} />
  );
}

/**
 * Grid card: image, age, name, price and Add. At most one pill, and only for
 * stock ("Only 3 left", "Out of stock"). The whole card links to the product;
 * Add and the heart sit above the link. Pass `wishlisted` to show the heart
 * (the wishlist page does; browse pages leave it out).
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
  const stockPill =
    product.stock.maxQty <= 0 ? (
      <Pill tone="bad">Out of stock</Pill>
    ) : product.stock.kind === "low" ? (
      <Pill tone="warn">{product.stock.label}</Pill>
    ) : null;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-kids-ink/10 bg-white transition-colors hover:border-kids-ink/25 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-kids-ink">
      <div className="relative aspect-square bg-kids-cream">
        <StoreProductImage src={product.image} alt="" className="h-full w-full" />
        {stockPill && <span className="absolute left-2 top-2 max-w-[calc(100%-3.5rem)]">{stockPill}</span>}
        {wishlisted !== undefined && (
          <WishlistButton
            productId={product.id}
            name={product.name}
            wishlisted={wishlisted}
            refreshOnChange={refreshOnWishlistChange}
            className="absolute right-1.5 top-1.5 z-10"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="truncate text-[13px] text-kids-ink/75">{product.ageLabel}</p>
        <h3 className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-snug text-kids-ink">
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {product.name}
          </Link>
        </h3>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
          <StorePrice pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} discountPercent={product.discountPercent} />
          {product.stock.maxQty > 0 && (
          <div className="relative z-10 ml-auto">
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
          )}
        </div>
      </div>
    </article>
  );
}
