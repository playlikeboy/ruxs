"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { adminAdjustLedger, adminCreatePayoutBatch, adminSaveSessionPolicy } from "@/features/payouts/actions";

const label = "mb-1.5 block text-sm font-medium text-ink";

function FormError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-control border border-bad/20 bg-bad/5 px-3 py-2 text-sm text-bad">
      {error}
    </p>
  );
}

/** Creates the draft payouts for a period and opens the batch for review. */
export function CreateBatchForm({ suggested, scope }: { suggested: { start: string; end: string }; scope: string }) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setError(null);
        startTransition(async () => {
          const res = await adminCreatePayoutBatch({ periodStart: data.get("periodStart"), periodEnd: data.get("periodEnd"), scope: data.get("scope") });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast.success(res.created ? "Draft batch created" : "This period already has a batch");
          router.push(`/admin/payouts/batches/${res.batchId}`);
        });
      }}
    >
      <div>
        <label htmlFor={`${id}-start`} className={label}>
          Period from
        </label>
        <input id={`${id}-start`} name="periodStart" type="date" required defaultValue={suggested.start} className={inputClass + " tabular-nums"} />
      </div>
      <div>
        <label htmlFor={`${id}-end`} className={label}>
          Period to
        </label>
        <input id={`${id}-end`} name="periodEnd" type="date" required defaultValue={suggested.end} className={inputClass + " tabular-nums"} />
      </div>
      <div>
        <label htmlFor={`${id}-scope`} className={label}>
          Providers
        </label>
        <select id={`${id}-scope`} name="scope" defaultValue={scope} className={inputClass}>
          <option value="all">All providers</option>
          <option value="classes">Kids classes</option>
          <option value="sessions">Trainers, physio, mehndi</option>
          <option value="delivery">Delivery vendors</option>
        </select>
      </div>
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Creating…" : "Create draft batch"}
      </button>
      <div className="sm:col-span-4">
        <FormError error={error} />
      </div>
    </form>
  );
}

/** A manual credit or debit on one provider's ledger. The form key makes a double submit post once. */
export function AdjustLedgerForm({ vendorId }: { vendorId: string }) {
  const router = useRouter();
  const id = useId();
  const [clientKey, setClientKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="grid gap-3 sm:grid-cols-[auto_1fr_2fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        setError(null);
        startTransition(async () => {
          const res = await adminAdjustLedger({ vendorId, direction: data.get("direction"), amountRupees: data.get("amountRupees"), note: data.get("note"), clientKey });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast.success("Adjustment posted");
          form.reset();
          setClientKey(crypto.randomUUID());
          router.refresh();
        });
      }}
    >
      <div>
        <label htmlFor={`${id}-direction`} className={label}>
          Type
        </label>
        <select id={`${id}-direction`} name="direction" defaultValue="credit" className={inputClass}>
          <option value="credit">Credit the provider</option>
          <option value="debit">Debit the provider</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-amount`} className={label}>
          Amount (₹)
        </label>
        <input id={`${id}-amount`} name="amountRupees" inputMode="decimal" required maxLength={12} placeholder="0.00" className={inputClass + " tabular-nums"} />
      </div>
      <div>
        <label htmlFor={`${id}-note`} className={label}>
          Reason
        </label>
        <input id={`${id}-note`} name="note" required minLength={3} maxLength={200} placeholder="Shown on the provider's statement" className={inputClass} />
      </div>
      <button type="submit" disabled={pending} className={buttonClass("secondary", "md")}>
        {pending ? "Posting…" : "Post adjustment"}
      </button>
      <div className="sm:col-span-4">
        <FormError error={error} />
      </div>
    </form>
  );
}

export interface PolicyValues {
  holdDays: number;
  payoutCycle: "weekly" | "fortnightly" | "monthly";
  payoutMinRupees: number;
  cashCommission: boolean;
  lateCancelChargePercent: number;
  noShowChargePercent: number;
  workshopCancelHours: number;
  autoCompleteHours: number;
}

function NumberRow({ id, name, labelText, hint, defaultValue, min, max, suffix }: { id: string; name: string; labelText: string; hint: string; defaultValue: number; min: number; max: number; suffix: string }) {
  return (
    <div className="grid gap-2 border-b border-line px-4 py-4 last:border-b-0 sm:grid-cols-[1fr_160px] sm:items-center sm:gap-6">
      <div>
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {labelText}
        </label>
        <p id={`${id}-hint`} className="mt-0.5 text-xs leading-5 text-muted">
          {hint}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <input id={id} name={name} type="number" inputMode="numeric" required min={min} max={max} step={1} defaultValue={defaultValue} aria-describedby={`${id}-hint`} className={inputClass + " tabular-nums"} />
        <span className="shrink-0 text-sm text-muted">{suffix}</span>
      </div>
    </div>
  );
}

/** The money policy for classes and sessions. Changes apply to sessions closed or cancelled from now on. */
export function SessionPolicyForm({ values }: { values: PolicyValues }) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        setError(null);
        startTransition(async () => {
          const res = await adminSaveSessionPolicy({
            holdDays: d.get("holdDays"),
            payoutCycle: d.get("payoutCycle"),
            payoutMinRupees: d.get("payoutMinRupees"),
            cashCommission: d.get("cashCommission") === "on",
            lateCancelChargePercent: d.get("lateCancelChargePercent"),
            noShowChargePercent: d.get("noShowChargePercent"),
            workshopCancelHours: d.get("workshopCancelHours"),
            autoCompleteHours: d.get("autoCompleteHours"),
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast.success("Policy saved");
          router.refresh();
        });
      }}
    >
      <div className="rounded-card border border-line bg-surface">
        <NumberRow id={`${id}-hold`} name="holdDays" labelText="Hold after a session" hint="Days an earning waits before it can be paid out, so a dispute can be raised first." defaultValue={values.holdDays} min={0} max={30} suffix="days" />
        <div className="grid gap-2 border-b border-line px-4 py-4 sm:grid-cols-[1fr_160px] sm:items-center sm:gap-6">
          <div>
            <label htmlFor={`${id}-cycle`} className="block text-sm font-medium text-ink">
              Payout cycle
            </label>
            <p className="mt-0.5 text-xs leading-5 text-muted">The period the next batch suggests. Batches are still created by an admin.</p>
          </div>
          <select id={`${id}-cycle`} name="payoutCycle" defaultValue={values.payoutCycle} className={inputClass}>
            <option value="weekly">Weekly</option>
            <option value="fortnightly">Every 2 weeks</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        <NumberRow id={`${id}-min`} name="payoutMinRupees" labelText="Minimum payout" hint="A smaller balance carries forward to the next payout." defaultValue={values.payoutMinRupees} min={1} max={100000} suffix="₹" />
        <NumberRow id={`${id}-late`} name="lateCancelChargePercent" labelText="Late cancellation charge" hint="Share of a prepaid session kept when a household cancels inside the provider's free-cancellation window. The provider earns it." defaultValue={values.lateCancelChargePercent} min={0} max={100} suffix="%" />
        <NumberRow id={`${id}-noshow`} name="noShowChargePercent" labelText="No-show charge" hint="Share of a prepaid session kept when the household does not turn up. The rest is refunded." defaultValue={values.noShowChargePercent} min={0} max={100} suffix="%" />
        <NumberRow id={`${id}-workshop`} name="workshopCancelHours" labelText="Workshop free cancellation" hint="Hours before a workshop's first day until which a seat can be cancelled without a charge." defaultValue={values.workshopCancelHours} min={0} max={720} suffix="hours" />
        <NumberRow id={`${id}-auto`} name="autoCompleteHours" labelText="Auto-complete prepaid sessions" hint="Hours after a prepaid session ends before it is marked attended on its own, if the provider never closed it." defaultValue={values.autoCompleteHours} min={1} max={720} suffix="hours" />
        <div className="flex items-start gap-3 px-4 py-4">
          <input id={`${id}-cash`} name="cashCommission" type="checkbox" defaultChecked={values.cashCommission} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
          <div>
            <label htmlFor={`${id}-cash`} className="block text-sm font-medium text-ink">
              Charge the RUXs fee on pay-at-session classes
            </label>
            <p className="mt-0.5 text-xs leading-5 text-muted">Off: RUXs takes nothing on cash classes. On: the fee is recorded when the provider marks the cash collected and is deducted from their next payout.</p>
          </div>
        </div>
      </div>
      <FormError error={error} />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
        {pending ? "Saving…" : "Save policy"}
      </button>
    </form>
  );
}
