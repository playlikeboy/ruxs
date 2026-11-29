import { Pill, type PillTone } from "@/components/app-ui/pill";
import { STORE_PAYMENT_STATUS_LABELS } from "@/core/store";
import type { StoreOrderStatus, StorePaymentMode, StorePaymentStatus } from "@/features/store/types";

/** Order status -> Pill tone (docs/APP_DESIGN_SYSTEM.md §2.1 status table). */
export const STORE_STATUS_TONE: Record<StoreOrderStatus, PillTone> = {
  awaiting_payment: "warn",
  placed: "info",
  packed: "info",
  out_for_delivery: "info",
  delivered: "good",
  cancelled: "bad",
  returned: "neutral",
};

/** Statuses still moving towards the door; everything else is "Past". */
export function isActiveStoreOrder(status: StoreOrderStatus): boolean {
  return status === "awaiting_payment" || status === "placed" || status === "packed" || status === "out_for_delivery";
}

/** Order status as word plus colour. */
export function StoreStatusPill({ status, label, className }: { status: StoreOrderStatus; label: string; className?: string }) {
  return (
    <Pill tone={STORE_STATUS_TONE[status]} className={className}>
      {label}
    </Pill>
  );
}

/** "Paid online", "Pay on delivery", "Refund due"… */
export function paymentLine(mode: StorePaymentMode, status: StorePaymentStatus): string {
  if (status === "unpaid") return mode === "cod" ? "Pay on delivery" : "Not paid yet";
  if (status === "paid") return mode === "cod" ? "Paid on delivery" : "Paid online";
  return STORE_PAYMENT_STATUS_LABELS[status];
}
