import { Pill, type PillTone } from "@/components/app-ui/pill";
import { STATUS_LABEL, type ShopOrderStatus } from "@/core/shop";

/** Household order status, as a kit Pill: the word first, colour second (APP_DESIGN_SYSTEM §2.1). */
export const ORDER_STATUS_TONE: Record<ShopOrderStatus, PillTone> = {
  awaiting_payment: "warn",
  placed: "accent",
  accepted: "info",
  out_for_delivery: "info",
  delivered: "good",
  cancelled: "bad",
  rejected: "bad",
};

export function OrderStatusPill({ status }: { status: string }) {
  const s = status as ShopOrderStatus;
  return <Pill tone={ORDER_STATUS_TONE[s] ?? "neutral"}>{STATUS_LABEL[s] ?? status}</Pill>;
}

const TONE: Record<ShopOrderStatus, string> = {
  awaiting_payment: "bg-app-canvas text-ink",
  placed: "bg-butter text-warn",
  accepted: "bg-sky text-[#1F5C99]",
  out_for_delivery: "bg-peach text-accent",
  delivered: "bg-mint text-good",
  cancelled: "bg-app-canvas text-muted",
  rejected: "bg-blush text-bad",
};

/** Merchant and admin order chip (DESIGN.md). Household screens use OrderStatusPill. */
export function StatusPill({ status }: { status: string }) {
  const s = status as ShopOrderStatus;
  return (
    <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold " + (TONE[s] ?? "bg-app-canvas text-ink")}>
      {STATUS_LABEL[s] ?? status}
    </span>
  );
}
