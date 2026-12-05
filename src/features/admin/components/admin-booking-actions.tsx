"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { XCircle } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { formatINR } from "@/core/money";
import { adminCancelBooking } from "@/features/admin/ops-actions";
import { AdminDialog } from "./admin-dialog";

/** Admin control for one open session: cancel it with a reason. */
export function AdminBookingActions({ bookingId, number, open, prepaidPaise }: { bookingId: string; number: string; open: boolean; prepaidPaise: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return <p className="px-4 py-3 text-sm text-muted">This session is closed. Nothing more can be changed here.</p>;

  return (
    <div className="space-y-3 px-4 py-3">
      <button type="button" disabled={pending} onClick={() => { setError(null); setCancelling(true); }} className={buttonClass("danger", "md")}>
        Cancel session
      </button>
      <p className="text-xs text-muted">Providers confirm and close their own sessions. To move a session to another time, cancel it and ask the household to book again.</p>

      <AdminDialog
        open={cancelling}
        onClose={() => setCancelling(false)}
        title={`Cancel session ${number}?`}
        description={prepaidPaise > 0 ? `The household paid ${formatINR(prepaidPaise)} online. An admin cancel refunds it in full: the refund shows as due on Payouts.` : "Nothing was paid online for this session, so nothing needs refunding."}
        icon={<XCircle className="h-5 w-5" />}
        busy={pending}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const res = await adminCancelBooking({ bookingId, reason: reason.trim() });
              if (!res.ok) {
                setError(res.error);
                return;
              }
              toast.success(res.refundPaise > 0 ? "Session cancelled. Refund is now due on Payouts." : "Session cancelled");
              setCancelling(false);
              setReason("");
              router.refresh();
            });
          }}
        >
          <div>
            <label htmlFor="admin-booking-cancel-reason" className="mb-1.5 block text-sm font-medium text-ink">
              Reason (the household and provider see this)
            </label>
            <Textarea id="admin-booking-cancel-reason" required minLength={5} maxLength={200} rows={3} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The provider is unwell today" />
          </div>
          {error && <p role="alert" className="rounded-control bg-blush px-3 py-2 text-sm font-medium text-bad">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => setCancelling(false)} className={buttonClass("secondary", "md")}>Keep session</button>
            <button type="submit" disabled={pending || reason.trim().length < 5} className={buttonClass("danger", "md")}>
              {pending ? "Cancelling…" : "Cancel session"}
            </button>
          </div>
        </form>
      </AdminDialog>
    </div>
  );
}
