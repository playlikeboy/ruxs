"use client";

import { UiIcon } from "@/components/ui/app-icon";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { markPaid } from "@/features/ledger/actions";

export function MarkPaidDialog({
  slug,
  invoiceId,
  customerName,
  billNumber,
  closingPaise,
}: {
  slug: string;
  invoiceId: string;
  customerName: string;
  billNumber: string;
  closingPaise: number;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [amountRupees, setAmountRupees] = useState((closingPaise / 100).toString());
  const [notes, setNotes] = useState("");
  // Same id on a retry of this payment, a new one after it is recorded.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amountRupees);
    if (isNaN(val) || val <= 0) {
      toast.error("Enter the amount you received");
      return;
    }

    startTransition(async () => {
      const res = await markPaid({
        slug,
        invoiceId,
        amountRupees: val,
        notes: notes.trim() || undefined,
        requestId,
      });

      if (!res.ok) {
        const errorMsg = "error" in res && typeof res.error === "string" ? res.error : "Failed to record payment";
        toast.error(errorMsg);
      } else {
        toast.success(`Payment recorded for ${billNumber}`);
        setIsOpen(false);
        setNotes("");
        setRequestId(crypto.randomUUID());
        router.refresh();
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={buttonClass("secondary", "sm")}
      >
        Record payment
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-ink/40 backdrop-blur-xs"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !isPending) setIsOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`paytitle-${invoiceId}`}
            className="w-full max-w-md bg-surface rounded-t-[16px] sm:rounded-[12px] border border-line p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 id={`paytitle-${invoiceId}`} className="text-base font-semibold text-ink">Record payment</h3>
                <p className="text-xs text-muted">
                  {billNumber} • {customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="-m-2 flex h-11 w-11 items-center justify-center rounded-control text-muted hover:text-ink"
              >
                <UiIcon name="close" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Amount received (₹)" htmlFor={`payamt-${invoiceId}`} hint={`Due on this bill: ₹${(closingPaise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`}>
                <Input
                  id={`payamt-${invoiceId}`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  className="tabular-nums"
                />
              </Field>

              <Field label="Reference or mode (optional)" htmlFor={`paynotes-${invoiceId}`}>
                <Input
                  id={`paynotes-${invoiceId}`}
                  type="text"
                  placeholder="Cash, UPI ref…"
                  value={notes}
                  maxLength={200}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className={buttonClass("secondary", "md", "flex-1")}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className={buttonClass("primary", "md", "flex-1")}
                >
                  {isPending ? "Recording…" : "Record payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
