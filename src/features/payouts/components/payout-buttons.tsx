"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { AdminDialog } from "@/features/admin/components/admin-dialog";
import {
  adminApprovePayoutBatch,
  adminCancelPayoutBatch,
  adminFailPayout,
  adminMarkKidsRefunded,
  adminMarkPayoutPaid,
  adminRecordPayout,
  adminRefundBooking,
  adminRefundClosedSession,
  adminRefundShopOrder,
  adminRejectPayout,
  adminReversePayout,
  adminStartBatchTransfers,
  requestWithdrawal,
} from "@/features/payouts/actions";

type Result = { ok: true } | { ok: false; error: string };
type Variant = "primary" | "secondary" | "danger" | "dark";

interface TextField {
  name: string;
  label: string;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  inputMode?: "text" | "decimal";
}

/**
 * A button that opens a confirm dialog, optionally with labelled fields
 * (a UTR, a reason), and runs one server action. The dialog stays open on an
 * error so nothing typed is lost.
 */
function DialogAction({
  label,
  variant = "secondary",
  size = "sm",
  className,
  title,
  description,
  fields = [],
  confirmLabel,
  busyLabel = "Saving…",
  danger = false,
  done,
  run,
}: {
  label: string;
  variant?: Variant;
  size?: "sm" | "md";
  className?: string;
  title: string;
  description?: React.ReactNode;
  fields?: TextField[];
  confirmLabel: string;
  busyLabel?: string;
  danger?: boolean;
  done: string;
  run: (values: Record<string, string>) => Promise<Result>;
}) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const missing = fields.some((f) => f.required && !(values[f.name] ?? "").trim());

  function close() {
    setOpen(false);
    setError(null);
    setValues({});
  }

  return (
    <>
      <button type="button" className={buttonClass(variant, size, className)} onClick={() => setOpen(true)}>
        {label}
      </button>
      <AdminDialog open={open} onClose={close} title={title} description={description} tone={danger ? "bad" : "accent"} busy={pending}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (missing) return;
            setError(null);
            startTransition(async () => {
              const res = await run(values);
              if (!res.ok) {
                setError(res.error);
                return;
              }
              toast.success(done);
              close();
              router.refresh();
            });
          }}
        >
          {fields.map((f, i) => (
            <div key={f.name}>
              <label htmlFor={`${id}-${f.name}`} className="mb-1.5 block text-sm font-medium text-ink">
                {f.label}
              </label>
              <input
                id={`${id}-${f.name}`}
                className={inputClass}
                value={values[f.name] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                placeholder={f.placeholder}
                inputMode={f.inputMode}
                autoComplete="off"
                autoFocus={i === 0}
                maxLength={200}
                aria-describedby={f.hint ? `${id}-${f.name}-hint` : undefined}
              />
              {f.hint && (
                <p id={`${id}-${f.name}-hint`} className="mt-1 text-xs text-muted">
                  {f.hint}
                </p>
              )}
            </div>
          ))}
          {error && (
            <p role="alert" className="rounded-control border border-bad/20 bg-bad/5 px-3 py-2 text-sm text-bad">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className={buttonClass("secondary", "md")} onClick={close} disabled={pending}>
              Not now
            </button>
            <button type="submit" className={buttonClass(danger ? "danger" : "primary", "md")} disabled={pending || missing}>
              {pending ? busyLabel : confirmLabel}
            </button>
          </div>
        </form>
      </AdminDialog>
    </>
  );
}

const utr: TextField = { name: "reference", label: "UTR or transfer reference", hint: "From your bank or UPI app. Each reference can be used once.", required: true };
const why = (hint: string): TextField => ({ name: "reason", label: "Reason", hint, required: true });

/* ------------------------------- Merchant -------------------------------- */

export function RequestWithdrawalButton({ slug, label, upiVpa }: { slug: string; label: string; upiVpa?: string | null }) {
  return (
    <DialogAction
      label={label}
      variant="primary"
      size="md"
      className="w-full sm:w-auto"
      title="Request a payout now?"
      description={`RUXs sends your full available balance${upiVpa ? ` to ${upiVpa}` : ""} and marks it paid here. You can have one payout in progress at a time.`}
      confirmLabel="Request payout"
      busyLabel="Requesting…"
      done="Payout requested"
      run={() => requestWithdrawal({ slug })}
    />
  );
}

/* --------------------------------- Admin --------------------------------- */

export function MarkPayoutPaidButton({ payoutId, amountLabel, to }: { payoutId: string; amountLabel?: string; to?: string | null }) {
  return (
    <DialogAction
      label="Mark paid"
      variant="dark"
      title={amountLabel ? `Record ${amountLabel} as sent` : "Record this transfer"}
      description={to ? `Sent to ${to}. This debits the provider's balance and cannot be edited; a returned transfer is reversed instead.` : "This debits the provider's balance and cannot be edited; a returned transfer is reversed instead."}
      fields={[utr]}
      confirmLabel="Mark paid"
      done="Marked as paid"
      run={(v) => adminMarkPayoutPaid({ payoutId, reference: v.reference ?? "" })}
    />
  );
}

export function RejectPayoutButton({ payoutId, label = "Reject" }: { payoutId: string; label?: string }) {
  return (
    <DialogAction
      label={label}
      title={label === "Reject" ? "Reject this payout request?" : "Remove this provider from the batch?"}
      description="Nothing is sent. The money stays in the provider's balance for the next payout."
      fields={[{ name: "note", label: "Note for the provider (optional)" }]}
      confirmLabel={label}
      danger
      done={label === "Reject" ? "Request rejected" : "Removed from the batch"}
      run={(v) => adminRejectPayout({ payoutId, note: v.note || undefined })}
    />
  );
}

export function FailPayoutButton({ payoutId }: { payoutId: string }) {
  return (
    <DialogAction
      label="Mark failed"
      title="This transfer did not go through?"
      description="Nothing was debited. The amount returns to the provider's available balance and the next batch picks it up."
      fields={[why("For example: UPI ID not found, bank declined.")]}
      confirmLabel="Mark failed"
      danger
      done="Marked as failed"
      run={(v) => adminFailPayout({ payoutId, reason: v.reason ?? "" })}
    />
  );
}

export function ReversePayoutButton({ payoutId, amountLabel }: { payoutId: string; amountLabel: string }) {
  return (
    <DialogAction
      label="Reverse"
      title={`Reverse the ${amountLabel} payout?`}
      description="Use this only when the money came back to RUXs. A reversing entry returns the amount to the provider's balance."
      fields={[why("For example: returned by the bank.")]}
      confirmLabel="Reverse payout"
      danger
      done="Payout reversed"
      run={(v) => adminReversePayout({ payoutId, reason: v.reason ?? "" })}
    />
  );
}

export function RecordPayoutButton({ vendorId, amountLabel }: { vendorId: string; amountLabel: string }) {
  return (
    <DialogAction
      label={`Pay ${amountLabel}`}
      title={`Record a ${amountLabel} payout`}
      description="For a one-off transfer outside a batch. Send the money first, then record its reference here."
      fields={[utr]}
      confirmLabel="Record payout"
      done="Payout recorded"
      run={(v) => adminRecordPayout({ vendorId, reference: v.reference ?? "" })}
    />
  );
}

export function ApproveBatchButton({ batchId, count, totalLabel }: { batchId: string; count: number; totalLabel: string }) {
  return (
    <DialogAction
      label="Approve batch"
      variant="primary"
      size="md"
      title={`Approve ${count} ${count === 1 ? "payout" : "payouts"}, ${totalLabel}?`}
      description="Each amount is checked against the ledger again. A provider whose balance fell since the draft is lowered or left out."
      confirmLabel="Approve"
      done="Batch approved"
      run={() => adminApprovePayoutBatch({ batchId })}
    />
  );
}

export function StartBatchButton({ batchId }: { batchId: string }) {
  return (
    <DialogAction
      label="Transfers started"
      variant="secondary"
      size="md"
      title="Mark the approved payouts as being sent?"
      description="Use this when the transfers are in progress. Record each UTR as it completes."
      confirmLabel="Mark as processing"
      done="Marked as processing"
      run={() => adminStartBatchTransfers({ batchId })}
    />
  );
}

export function CancelBatchButton({ batchId }: { batchId: string }) {
  return (
    <DialogAction
      label="Cancel batch"
      variant="secondary"
      size="md"
      title="Cancel this draft batch?"
      description="Every draft payout is released. The money stays in each provider's balance and you can create the period again."
      fields={[{ name: "note", label: "Note (optional)" }]}
      confirmLabel="Cancel batch"
      danger
      done="Batch cancelled"
      run={(v) => adminCancelPayoutBatch({ batchId, note: v.note || undefined })}
    />
  );
}

export function RefundOrderButton({ orderId, amountLabel }: { orderId: string; amountLabel: string }) {
  return (
    <DialogAction
      label={`Refund ${amountLabel}`}
      title={`Refund ${amountLabel} through Razorpay?`}
      description="The money goes back to the customer's original payment method. This cannot be undone."
      confirmLabel="Send refund"
      busyLabel="Refunding…"
      danger
      done="Refund issued through Razorpay"
      run={() => adminRefundShopOrder({ orderId })}
    />
  );
}

export function RefundBookingButton({ bookingId, amountLabel }: { bookingId: string; amountLabel: string }) {
  return (
    <DialogAction
      label={`Refund ${amountLabel}`}
      title={`Refund ${amountLabel} through Razorpay?`}
      description="The money goes back to the household's original payment method. This cannot be undone."
      confirmLabel="Send refund"
      busyLabel="Refunding…"
      danger
      done="Refund issued through Razorpay"
      run={() => adminRefundBooking({ bookingId })}
    />
  );
}

export function MarkKidsRefundedButton({ kind, id, amountLabel }: { kind: "kids_booking" | "kids_enrollment"; id: string; amountLabel: string }) {
  return (
    <DialogAction
      label={`Mark ${amountLabel} refunded`}
      title={`Record the ${amountLabel} refund as sent?`}
      description="Send the money to the family first. This only records that it was returned."
      confirmLabel="Mark refunded"
      done="Marked as refunded"
      run={() => adminMarkKidsRefunded({ kind, id })}
    />
  );
}

export function RefundSessionButton({ kind, id, maxLabel }: { kind: "booking" | "kids_booking" | "kids_enrollment"; id: string; maxLabel: string }) {
  return (
    <DialogAction
      label="Refund"
      title="Refund this closed session?"
      description={`For a dispute after the session. The household is owed the amount and the provider's earning is reversed by the same share; if it was already paid out, the next payout is reduced. Up to ${maxLabel}.`}
      fields={[
        { name: "refundRupees", label: "Refund amount in ₹ (leave empty for the full price)", inputMode: "decimal", placeholder: "Full price" },
        why("Kept on the ledger entry."),
      ]}
      confirmLabel="Refund and reverse"
      danger
      done="Refund recorded and earning reversed"
      run={(v) => adminRefundClosedSession({ kind, id, refundRupees: v.refundRupees?.trim() || undefined, reason: v.reason ?? "" })}
    />
  );
}
