"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cancelMyOrder } from "@/features/consumer/actions";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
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
      className="inline-flex min-h-12 w-full items-center justify-center rounded-control border border-line bg-surface px-5 text-[15px] font-semibold text-bad transition-colors hover:border-bad/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
    >
      {pending ? "Cancelling…" : "Cancel order"}
    </button>
  );
}
