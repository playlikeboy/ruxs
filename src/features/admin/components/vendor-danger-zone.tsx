"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { adminDeleteVendor } from "@/features/admin/actions";
import { AdminDialog } from "./admin-dialog";

interface VendorDangerZoneProps {
  vendorId: string;
  vendorName: string;
  status: string;
}

const SOLID_BAD =
  "inline-flex min-h-11 select-none items-center justify-center gap-1.5 rounded-control bg-bad px-4 text-sm font-semibold text-white transition hover:bg-bad/90 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function VendorDangerZone({ vendorId, vendorName }: VendorDangerZoneProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const close = () => {
    setOpen(false);
    setConfirmText("");
    setReason("");
    setError(null);
  };

  const handleDelete = () => {
    setError(null);
    startTransition(async () => {
      const res = await adminDeleteVendor({ vendorId, confirmName: confirmText, reason: reason.trim() || undefined });
      if (!res.ok) {
        if ("protectedByLedger" in res && res.protectedByLedger) {
          toast.warning("Store suspended instead", { description: res.error, duration: 8000 });
          close();
          router.refresh();
        } else {
          setError(res.error || "Failed to delete store");
        }
      } else {
        toast.success(res.message || "Store deleted permanently");
        close();
        router.push("/admin/vendors");
      }
    });
  };

  const confirmed = confirmText.trim().toLowerCase() === vendorName.trim().toLowerCase();

  return (
    <section aria-labelledby="danger-zone-title" className="rounded-card border border-bad/20 bg-bad/5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 id="danger-zone-title" className="flex items-center gap-1.5 text-base font-semibold text-bad">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Delete store
          </h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Deleting removes this store&apos;s catalogue, settings and staff access for good. A store with orders, bookings or money history is suspended and paused instead, so its records stay intact.
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("danger", "md")}>
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete store
        </button>
      </div>

      <AdminDialog open={open} onClose={close} busy={pending} icon={<Trash2 className="h-5 w-5" />} title={`Delete ${vendorName}?`} description="This can't be undone.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (confirmed) handleDelete();
          }}
        >
          <ul className="list-disc space-y-1.5 rounded-[12px] bg-bg py-3 pl-8 pr-3.5 text-sm text-muted">
            <li>A store with no orders, bookings or money history is deleted permanently, with its login.</li>
            <li>A store with history is suspended and paused instead.</li>
            <li>Either way, the action is recorded in the audit log.</li>
          </ul>
          <div className="space-y-1.5">
            <label htmlFor="delete-reason" className="block text-sm font-medium text-ink">
              Reason <span className="font-normal text-muted">(optional)</span>
            </label>
            <Input id="delete-reason" autoComplete="off" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Test store, duplicate, owner closed down…" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="confirm-vendor-name" className="block text-sm font-medium text-ink">
              Type <span className="select-all font-mono font-semibold text-bad">{vendorName}</span> to confirm
            </label>
            <Input id="confirm-vendor-name" autoComplete="off" autoCapitalize="off" spellCheck={false} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={vendorName} />
          </div>
          {error && (
            <p role="alert" className="rounded-[12px] border border-bad/20 bg-bad/5 px-3 py-2 text-sm font-medium text-bad">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" disabled={pending} onClick={close} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={pending || !confirmed} className={SOLID_BAD}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
              {pending ? "Deleting…" : "Delete store"}
            </button>
          </div>
        </form>
      </AdminDialog>
    </section>
  );
}
