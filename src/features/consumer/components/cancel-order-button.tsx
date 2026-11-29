"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { XCircle } from "lucide-react";
import { cancelMyOrder } from "@/features/consumer/actions";
import { AppButton } from "@/components/app-ui/button";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <AppButton
      variant="danger"
      block
      icon={XCircle}
      pending={pending}
      onClick={() => {
        if (!window.confirm("Cancel this order?")) return;
        startTransition(async () => {
          const res = await cancelMyOrder({ orderId });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Order cancelled");
            router.refresh();
          }
        });
      }}
    >
      {pending ? "Cancelling…" : "Cancel order"}
    </AppButton>
  );
}
