"use client";

import { useState, useTransition } from "react";
import { Bell, BellRing } from "lucide-react";
import { toast } from "sonner";
import { actionClass } from "@/components/app-ui/tone";
import { setStoreStockAlert } from "@/features/store/actions";

/** "Notify me" for a sold-out product: one email when it is back in stock. */
export function StockAlertButton({
  productId,
  name,
  subscribed,
  size = "lg",
}: {
  productId: string;
  name: string;
  subscribed: boolean;
  size?: "sm" | "lg";
}) {
  const [on, setOn] = useState(subscribed);
  const [pending, startTransition] = useTransition();
  const Icon = on ? BellRing : Bell;

  function toggle() {
    const next = !on;
    startTransition(async () => {
      try {
        const res = await setStoreStockAlert({ productId, on: next });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setOn(res.subscribed);
        toast.success(res.subscribed ? "We will email you when it is back in stock" : "Alert turned off");
      } catch {
        toast.error("Could not save the alert. Check your connection and try again.");
      }
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-busy={pending}
      aria-pressed={on}
      className={actionClass("kids", on || size === "sm" ? "secondary" : "primary", "w-full", size === "lg" ? "md" : "sm")}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      {on ? "Alert on" : "Notify me"}
      <span className="sr-only">{on ? `. Turn off the back-in-stock email for ${name}` : ` when ${name} is back in stock`}</span>
    </button>
  );
}
