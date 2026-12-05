"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, PauseCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { inputClass } from "@/components/ui/field";
import { adminSetVendorStatus } from "@/features/admin/actions";
import { AdminDialog } from "./admin-dialog";

type Status = "pending" | "active" | "suspended";

const GOOD = "inline-flex min-h-11 select-none items-center justify-center gap-1.5 rounded-control bg-good px-4 text-sm font-semibold text-white transition hover:bg-good/90 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const ASK: Record<"suspended" | "pending", { title: string; description: string; label: string; done: string; placeholder: string }> = {
  suspended: {
    title: "Suspend this store?",
    description: "It disappears from the app and its merchant panel locks. Orders and money records stay.",
    label: "Suspend store",
    done: "Store suspended",
    placeholder: "Unpaid dues, complaints, owner asked to close…",
  },
  pending: {
    title: "Move back to pending review?",
    description: "The store is hidden from the app until it is approved again.",
    label: "Move to pending",
    done: "Store moved to pending review",
    placeholder: "Documents to re-check, address changed…",
  },
};

/**
 * Approve, suspend, reactivate or send back to review. Suspending and sending
 * back need a reason, which is kept in the store's activity log.
 */
export function VendorStatusControls({ vendorId, status, className, primaryOnly = false }: { vendorId: string; status: string; className?: string; /** Page header: leave out "Back to review". */ primaryOnly?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState<"suspended" | "pending" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const change = (to: Status, why?: string) =>
    startTransition(async () => {
      const res = await adminSetVendorStatus({ vendorId, status: to, reason: why });
      if (!res.ok) {
        if (to === "active") toast.error(res.error);
        else setError(res.error);
        return;
      }
      toast.success(to === "active" ? (status === "pending" ? "Store approved" : "Store reactivated") : ASK[to].done);
      setAsking(null);
      setReason("");
      router.refresh();
    });

  const close = () => {
    setAsking(null);
    setReason("");
    setError(null);
  };
  const ask = asking ? ASK[asking] : null;

  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {status === "pending" && (
        <button type="button" disabled={pending} onClick={() => change("active")} className={GOOD}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Approve
        </button>
      )}
      {status === "suspended" && (
        <button type="button" disabled={pending} onClick={() => change("active")} className={GOOD}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reactivate
        </button>
      )}
      {status === "active" && !primaryOnly && (
        <button type="button" disabled={pending} onClick={() => setAsking("pending")} className={buttonClass("secondary", "md")}>
          Back to review
        </button>
      )}
      {status !== "suspended" && (
        <button type="button" disabled={pending} onClick={() => setAsking("suspended")} className={buttonClass("danger", "md")}>
          <PauseCircle className="h-4 w-4" aria-hidden="true" /> Suspend
        </button>
      )}

      <AdminDialog open={asking !== null} onClose={close} busy={pending} icon={<PauseCircle className="h-5 w-5" />} tone={asking === "suspended" ? "bad" : "accent"} title={ask?.title ?? ""} description={ask?.description}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!asking) return;
            if (reason.trim().length < 3) {
              setError("Give a reason (at least 3 characters)");
              return;
            }
            setError(null);
            change(asking, reason.trim());
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="status-reason" className="block text-sm font-medium text-ink">
              Reason <span className="font-normal text-muted">(kept in the activity log, not shown to the merchant)</span>
            </label>
            <textarea
              id="status-reason"
              autoFocus
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={ask?.placeholder}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "status-reason-error" : undefined}
              className={cn(inputClass, "min-h-24 py-2.5")}
            />
            {error && (
              <p id="status-reason-error" role="alert" className="text-sm font-medium text-bad">
                {error}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={pending} onClick={close} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={pending} className={buttonClass(asking === "suspended" ? "danger" : "dark", "md")}>
              {pending ? "Saving…" : ask?.label}
            </button>
          </div>
        </form>
      </AdminDialog>
    </div>
  );
}
