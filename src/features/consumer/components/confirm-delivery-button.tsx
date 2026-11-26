"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Clock, Loader2, PackageCheck } from "lucide-react";
import { confirmMyOrderDelivered } from "@/features/consumer/actions";
import type { ShopOrderStatus } from "@/core/shop";
import { actionClass } from "@/components/app-ui/tone";

export function ConfirmDeliveryButton({
  orderId,
  vendorDeliveredAt,
  consumerDeliveredAt,
  status,
}: {
  orderId: string;
  vendorDeliveredAt?: Date | string | null;
  consumerDeliveredAt?: Date | string | null;
  status: ShopOrderStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const isConsumerConfirmed = Boolean(consumerDeliveredAt);
  const isVendorConfirmed = Boolean(vendorDeliveredAt);

  // If already delivered, no need for active confirmation button
  if (status === "delivered" || status === "cancelled" || status === "rejected" || status === "awaiting_payment") {
    return null;
  }

  function handleConfirm() {
    startTransition(async () => {
      const res = await confirmMyOrderDelivered({ orderId });
      if (!res.ok) {
        toast.error(res.error);
      } else {
        if ("isDelivered" in res && res.isDelivered) {
          toast.success("Order delivered. You and the store both confirmed.");
        } else {
          toast.success("Thanks for confirming. Waiting for the store to confirm.");
        }
        router.refresh();
      }
    });
  }

  if (isConsumerConfirmed && !isVendorConfirmed) {
    return (
      <p role="status" className="flex items-start gap-2 text-[15px] text-muted">
        <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        You confirmed you got it. Waiting for the store to confirm.
      </p>
    );
  }

  const icon = pending ? (
    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
  ) : (
    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
  );

  if (isVendorConfirmed && !isConsumerConfirmed) {
    return (
      <div className="space-y-3">
        <p className="flex items-start gap-2 text-[15px] text-ink">
          <PackageCheck className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden="true" />
          The store marked this order as delivered.
        </p>
        <button type="button" disabled={pending} aria-busy={pending} onClick={handleConfirm} className={actionClass("daily", "primary", "w-full")}>
          {icon}
          {pending ? "Confirming…" : "I received my order"}
        </button>
      </div>
    );
  }

  // Active delivery (accepted or out for delivery): the household can confirm it arrived.
  return (
    <button type="button" disabled={pending} aria-busy={pending} onClick={handleConfirm} className={actionClass("daily", "secondary", "w-full")}>
      {icon}
      {pending ? "Confirming…" : "Mark as received"}
    </button>
  );
}
