"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Heart, ShoppingBag } from "lucide-react";
import { IconLink } from "@/components/app-ui/button";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { cartCount, useCart } from "@/features/consumer/components/cart-store";
import { bagCount, useStoreBag } from "./bag-store";

/** Where the back arrow goes when a page does not say. */
function defaultBack(pathname: string): string {
  if (pathname === "/app/kids/shop/orders") return "/app/account";
  if (pathname.startsWith("/app/kids/shop/orders/")) return "/app/kids/shop/orders";
  return "/app/kids/shop";
}

function backLabelFor(href: string): string {
  if (href === "/app/account") return "Back to Account";
  if (href === "/app/kids/shop/orders") return "Back to RUXs Store orders";
  if (href === "/app/kids/shop") return "Back to the store";
  return "Back";
}

/** The Bag link: one Bag for local stores and the RUXs Store, so its count is both. */
export function StoreBagIconLink() {
  const count = bagCount(useStoreBag()) + cartCount(useCart());
  return <IconLink href="/app/cart" label="Bag" icon={ShoppingBag} tone="kids" badge={count} />;
}

/** Wishlist plus Bag: the Store's two header actions. */
function StoreActions({ pathname }: { pathname: string }) {
  const onWishlist = pathname === "/app/kids/shop/wishlist";
  return (
    <>
      <IconLink href="/app/kids/shop/wishlist" label="Wishlist" icon={Heart} tone="kids" current={onWishlist} />
      <StoreBagIconLink />
    </>
  );
}

/**
 * The Store's one header. On the Store home it is the large "RUXs Store" title;
 * on every other Store page it is the sticky bar with a back arrow, the page's
 * title and the wishlist and Bag icons.
 *
 * `titleIsHeading={false}` is for pages whose body owns the `h1` (a product):
 * the bar then shows its title as plain text so the page keeps one h1.
 * `action` replaces the default Wishlist + Bag pair (at most two controls).
 */
export function StoreBar({
  title = "RUXs Store",
  subtitle,
  back,
  backLabel,
  titleIsHeading = true,
  action,
}: {
  title?: string;
  subtitle?: string;
  back?: string;
  backLabel?: string;
  titleIsHeading?: boolean;
  action?: ReactNode;
}) {
  const pathname = usePathname();
  const actions = action ?? <StoreActions pathname={pathname} />;

  if (pathname === "/app/kids/shop") {
    return <ScreenHeader size="large" title="RUXs Store" subtitle={subtitle} tone="kids" action={actions} />;
  }

  const href = back ?? defaultBack(pathname);
  return (
    <ScreenHeader
      title={title}
      subtitle={subtitle}
      back={href}
      backLabel={backLabel ?? backLabelFor(href)}
      tone="kids"
      titleAs={titleIsHeading ? "h1" : "span"}
      action={actions}
    />
  );
}
