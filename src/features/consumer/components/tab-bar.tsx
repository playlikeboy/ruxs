"use client";

import { usePathname } from "next/navigation";
import { AppTabBarView, type AppTabKey } from "@/components/app-ui/tab-bar-view";
import { bagCount, useStoreBag } from "@/features/store/components/bag-store";
import { cartCount, useCart } from "./cart-store";

const STORE = "/app/kids/shop";

/** Account owns every "your stuff" screen, including kids bookings and Store orders (APP_DESIGN_SYSTEM §4). */
const ACCOUNT_PATHS = [
  "/app/account",
  "/app/orders",
  "/app/plans",
  "/app/bookings",
  "/app/tickets",
  "/app/kids/bookings",
  "/app/kids/children",
  "/app/kids/passes",
  "/app/kids/shop/orders",
];

function under(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(base + "/");
}

/** Which tab owns a path, checked in order: Account, Bag, Store, then Explore. */
function activeTab(pathname: string): AppTabKey {
  if (ACCOUNT_PATHS.some((p) => under(pathname, p))) return "account";
  if (under(pathname, "/app/cart") || under(pathname, `${STORE}/bag`)) return "bag";
  if (under(pathname, STORE)) return "store";
  return "explore";
}

function haptic() {
  try {
    navigator.vibrate?.(10);
  } catch {}
}

/** Wires the presentational tab bar: active tab from the path, one Bag badge for both bags. */
export function TabBar() {
  const pathname = usePathname();
  const count = cartCount(useCart()) + bagCount(useStoreBag());
  return <AppTabBarView active={activeTab(pathname)} bagCount={count} onNavigate={haptic} />;
}
