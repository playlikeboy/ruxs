"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { XCircle } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { adminMoveOrder } from "@/features/admin/ops-actions";
import { AdminDialog } from "./admin-dialog";

type Next = "accepted" | "out_for_delivery" | "delivered";
const NEXT: Record<string, { to: Next; label: string; confirm: string }[]> = {
  placed: [{ to: "accepted", label: "Accept for the store", confirm: "Accept this order on the store's behalf?" }],
  accepted: [
    { to: "out_for_delivery", label: "Mark on the way", confirm: "Mark this order as on the way?" },
    { to: "delivered", label: "Mark delivered", confirm: "Mark this order delivered? This writes the charge to the household's ledger and can't be undone here." },
  ],
  out_for_delivery: [{ to: "delivered", label: "Mark delivered", confirm: "Mark this order delivered? This writes the charge to the household's ledger and can't be undone here." }],
};

/** Admin controls for one open order: move it forward for the store, or cancel it with a reason. */
export function AdminOrderActions({ orderId, number, status, paidOnline }: { orderId: string; number: string; status: string; paidOnline: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<{ to: Next; label: string; confirm: string } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const open = ["awaiting_payment", "placed", "accepted", "out_for_delivery"].includes(status);
  if (!open) return <p className="px-4 py-3 text-sm text-muted">This order is closed. Nothing more can be changed here.</p>;

  const run = (to: Next | "cancelled", why?: string) =>
    start(async () => {
      setError(null);
      const res = await adminMoveOrder({ orderId, to, reason: why });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(to === "cancelled" ? (res.refundDue ? "Order cancelled. Refund is now due on Payouts." : "Order cancelled") : "Order updated");
      setConfirm(null);
      setCancelling(false);
      setReason("");
      router.refresh();
    });

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap gap-2">
        {(NEXT[status] ?? []).map((n) => (
          <button key={n.to} type="button" disabled={pending} onClick={() => { setError(null); setConfirm(n); }} className={buttonClass("secondary", "md")}>
            {n.label}
          </button>
        ))}
        <button type="button" disabled={pending} onClick={() => { setError(null); setCancelling(true); }} className={buttonClass("danger", "md")}>
          Cancel order
        </button>
      </div>
      <p className="text-xs text-muted">Stores normally move their own orders. Step in only when the store or household asks.</p>

      <AdminDialog open={!!confirm} onClose={() => setConfirm(null)} title={confirm?.label ?? ""} description={confirm?.confirm} tone="accent" busy={pending}>
        {error && <p role="alert" className="rounded-control bg-blush px-3 py-2 text-sm font-medium text-bad">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={pending} onClick={() => setConfirm(null)} className={buttonClass("secondary", "md")}>Keep as is</button>
          <button type="button" disabled={pending} onClick={() => confirm && run(confirm.to)} className={buttonClass("dark", "md")}>
            {pending ? "Saving…" : "Confirm"}
          </button>
        </div>
      </AdminDialog>

      <AdminDialog
        open={cancelling}
        onClose={() => setCancelling(false)}
        title={`Cancel order ${number}?`}
        description={paidOnline ? "The household paid online. Cancelling marks a refund as due on Payouts; no money moves until you pay it there." : "No money has been collected for this order, so nothing needs refunding."}
        icon={<XCircle className="h-5 w-5" />}
        busy={pending}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run("cancelled", reason.trim());
          }}
        >
          <div>
            <label htmlFor="admin-cancel-reason" className="mb-1.5 block text-sm font-medium text-ink">
              Reason (the household sees this)
            </label>
            <Textarea id="admin-cancel-reason" required minLength={5} maxLength={200} rows={3} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The store is closed today" />
          </div>
          {error && <p role="alert" className="rounded-control bg-blush px-3 py-2 text-sm font-medium text-bad">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => setCancelling(false)} className={buttonClass("secondary", "md")}>Keep order</button>
            <button type="submit" disabled={pending || reason.trim().length < 5} className={buttonClass("danger", "md")}>
              {pending ? "Cancelling…" : "Cancel order"}
            </button>
          </div>
        </form>
      </AdminDialog>
    </div>
  );
}
