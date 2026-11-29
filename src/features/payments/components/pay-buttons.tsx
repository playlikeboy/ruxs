"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { formatINR } from "@/core/money";
import {
  startBookingPayment,
  startDuesPayment,
  startOrderPayment,
  type CheckoutOptions,
} from "@/features/payments/actions";
import { AppButton } from "@/components/app-ui/button";
import type { ActionSize, ActionVariant } from "@/components/app-ui/tone";
import { useRazorpay, type PayOutcome } from "./use-razorpay";

type StartResult = { ok: true; checkout: CheckoutOptions } | { ok: false; error: string };

function report(outcome: PayOutcome) {
  if (outcome.status === "paid") toast.success("Payment received");
  else if (outcome.status === "failed") toast.error(outcome.error);
}

/**
 * Starts checkout and opens Razorpay. `busy` covers the server call too, so a
 * double tap cannot start two checkouts before the payment window opens.
 */
function usePayFlow(start: () => Promise<StartResult>) {
  const router = useRouter();
  const { pay, busy: paying } = useRazorpay();
  const [starting, startTransition] = useTransition();
  const run = () =>
    startTransition(async () => {
      try {
        const started = await start();
        if (!started.ok) {
          toast.error(started.error);
          return;
        }
        report(await pay(started.checkout));
      } catch {
        toast.error("Could not start the payment. Please try again.");
      }
      router.refresh();
    });
  return { run, busy: starting || paying };
}

/** "Pay ₹N" for an online order that is still waiting for payment. The screen's primary action. */
export function PayOrderButton({ orderId, totalPaise, block = true }: { orderId: string; totalPaise: number; block?: boolean }) {
  const { run, busy } = usePayFlow(() => startOrderPayment({ orderId }));
  return (
    <AppButton block={block} pending={busy} onClick={run}>
      {busy ? "Opening payment…" : `Pay ${formatINR(totalPaise)}`}
    </AppButton>
  );
}

/** Pays everything owed to one store through RUXs. */
export function PayDuesButton({
  vendorId,
  label,
  variant = "primary",
  size = "sm",
}: {
  vendorId: string;
  label: string;
  variant?: ActionVariant;
  size?: ActionSize;
}) {
  const { run, busy } = usePayFlow(() => startDuesPayment({ vendorId }));
  return (
    <AppButton variant={variant} size={size} pending={busy} onClick={run}>
      {busy ? "Opening…" : label}
    </AppButton>
  );
}

/** "Pay ₹N" for an online booking whose slot is still held. The screen's primary action. */
export function PayBookingButton({ bookingId, pricePaise, block = true }: { bookingId: string; pricePaise: number; block?: boolean }) {
  const { run, busy } = usePayFlow(() => startBookingPayment({ bookingId }));
  return (
    <AppButton block={block} pending={busy} onClick={run}>
      {busy ? "Opening payment…" : `Pay ${formatINR(pricePaise)}`}
    </AppButton>
  );
}
