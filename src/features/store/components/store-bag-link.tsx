"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, Heart, ShoppingBag } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { TONE } from "@/components/app-ui/tone";
import { bagCount, useStoreBag } from "./bag-store";

const t = TONE.kids;
const iconLink = cn("relative flex h-11 w-11 items-center justify-center rounded-full transition-colors", t.ink, t.hover, t.focus);

/** Where the back arrow goes when a page does not say. */
function defaultBack(pathname: string): string {
  if (pathname === "/app/kids/shop/orders") return "/app/account";
  if (pathname.startsWith("/app/kids/shop/orders/")) return "/app/kids/shop/orders";
  return "/app/kids/shop";
}

function backLabelFor(href: string): string {
  if (href === "/app/account") return "Back to Account";
  if (href === "/app/kids/shop/orders") return "Back to orders";
  if (href === "/app/kids/shop") return "Back to the store";
  return "Back";
}

/** The two Store actions: wishlist and the bag with its item count. */
function StoreActions({ pathname }: { pathname: string }) {
  const count = bagCount(useStoreBag());
  const onBag = pathname === "/app/kids/shop/bag";
  const onWishlist = pathname === "/app/kids/shop/wishlist";
  return (
    <>
      <Link href="/app/kids/shop/wishlist" aria-current={onWishlist ? "page" : undefined} aria-label="Wishlist" className={iconLink}>
        <Heart className={cn("h-5 w-5", onWishlist && "fill-accent text-accent")} aria-hidden="true" />
      </Link>
      <Link
        href="/app/kids/shop/bag"
        aria-current={onBag ? "page" : undefined}
        aria-label={count ? `Bag, ${count} ${count === 1 ? "item" : "items"}` : "Bag, empty"}
        className={iconLink}
      >
        <ShoppingBag className="h-5 w-5" aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[12px] font-bold tabular-nums text-white"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </>
  );
}

/**
 * The Store's one header. On the Store home it is the large "RUXs Store" title;
 * on every other Store page it is the sticky bar with a back arrow, the page's
 * title and the wishlist and bag icons.
 *
 * `titleIsHeading={false}` is for pages whose body owns the `h1` (a product,
 * an order): the bar then shows its title as plain text so the page keeps one h1.
 */
export function StoreBar({
  title = "RUXs Store",
  back,
  backLabel,
  titleIsHeading = true,
}: {
  title?: string;
  back?: string;
  backLabel?: string;
  titleIsHeading?: boolean;
}) {
  const pathname = usePathname();
  const actions = <StoreActions pathname={pathname} />;

  if (pathname === "/app/kids/shop") {
    return <ScreenHeader size="large" title="RUXs Store" tone="kids" bleed action={actions} />;
  }

  const href = back ?? defaultBack(pathname);
  const label = backLabel ?? backLabelFor(href);

  if (titleIsHeading) {
    return <ScreenHeader title={title} back={href} backLabel={label} tone="kids" bleed action={actions} />;
  }

  return (
    <header className={cn("sticky top-0 z-30 -mx-4 flex min-h-14 items-center gap-1 border-b px-2 pt-[env(safe-area-inset-top)]", t.bar)}>
      <Link href={href} aria-label={label} className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors", t.ink, t.hover, t.focus)}>
        <ChevronLeft className="h-6 w-6" aria-hidden="true" />
      </Link>
      <p className={cn("min-w-0 flex-1 truncate py-2 text-[17px] font-semibold leading-tight", t.ink, t.heading)}>{title}</p>
      <div className="flex shrink-0 items-center gap-1 pr-1">{actions}</div>
    </header>
  );
}
