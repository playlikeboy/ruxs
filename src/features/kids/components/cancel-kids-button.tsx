"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cancelKidsBookingAction, cancelWorkshopEnrollmentAction } from "../actions";
import { AppButton } from "@/components/app-ui/button";
import { Notice } from "@/components/app-ui/notice";

/** Cancels one class booking or workshop seat from its detail page. `confirmText` says what it costs right now. */
export function CancelKidsButton({ kind, id, label, confirmText }: { kind: "class" | "seat"; id: string; label: string; confirmText: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      {error && (
        <Notice kind="bad" title="That didn't work">
          {error}
        </Notice>
      )}
      <AppButton
        tone="kids"
        variant="danger"
        block
        pending={pending}
        onClick={() => {
          if (!window.confirm(confirmText)) return;
          setError(null);
          startTransition(async () => {
            const reason = "Guardian requested cancellation via app";
            const res = kind === "class" ? await cancelKidsBookingAction({ bookingId: id, reason }) : await cancelWorkshopEnrollmentAction({ enrollmentId: id, reason });
            if (!res.ok) {
              setError(res.error);
              return;
            }
            toast.success("Cancelled");
            router.refresh();
          });
        }}
      >
        {pending ? "Cancelling…" : label}
      </AppButton>
    </div>
  );
}
