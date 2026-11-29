"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, PackageCheck } from "lucide-react";
import { confirmMyOrderDelivered } from "@/features/consumer/actions";
import type { ShopOrderStatus } from "@/core/shop";
import { AppButton } from "@/components/app-ui/button";
import { Notice } from "@/components/app-ui/notice";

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
      <Notice kind="info" title="Waiting for the store">
        You confirmed you got it. The store confirms next.
      </Notice>
    );
  }

  if (isVendorConfirmed && !isConsumerConfirmed) {
    return (
      <div className="space-y-3">
        <p className="flex items-start gap-2 text-ui-body text-ink">
          <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-good" aria-hidden="true" />
          The store marked this order as delivered.
        </p>
        <AppButton block icon={CheckCircle2} pending={pending} onClick={handleConfirm}>
          {pending ? "Confirming…" : "I received my order"}
        </AppButton>
      </div>
    );
  }

  // Active delivery (accepted or out for delivery): the household can confirm it arrived.
  return (
    <AppButton variant="secondary" block icon={CheckCircle2} pending={pending} onClick={handleConfirm}>
      {pending ? "Confirming…" : "Mark as received"}
    </AppButton>
  );
}
