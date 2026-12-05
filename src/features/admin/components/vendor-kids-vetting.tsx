"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { inputClass } from "@/components/ui/field";
import { adminVerifyProviderAction } from "@/features/kids/actions";

type Verification = "pending" | "approved" | "rejected" | "suspended";
type Safety = "pending" | "passed" | "flagged";

/** Kids provider vetting: verification and child-safety review, with the reviewer's notes. */
export function VendorKidsVetting({ vendorId, verification, safety, notes }: { vendorId: string; verification: Verification; safety: Safety; notes: string }) {
  const router = useRouter();
  const [v, setV] = useState<Verification>(verification);
  const [s, setS] = useState<Safety>(safety);
  const [n, setN] = useState(notes);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = v !== verification || s !== safety || n !== notes;

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        // An approved provider with an unfinished safety review would be listed to parents: stop that here too.
        if (v === "approved" && s !== "passed") {
          setError("Approve only after the safety review has passed.");
          return;
        }
        startTransition(async () => {
          const res = await adminVerifyProviderAction({ vendorId, status: v, safetyReviewStatus: s, safetyNotes: n });
          if (!res.ok) setError(res.error);
          else {
            toast.success("Vetting saved");
            router.refresh();
          }
        });
      }}
    >
      <label className="block text-xs font-medium text-ink">
        Verification
        <select value={v} onChange={(e) => setV(e.target.value as Verification)} className={cn(inputClass, "mt-1")}>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
      </label>
      <label className="block text-xs font-medium text-ink">
        Child-safety review
        <select value={s} onChange={(e) => setS(e.target.value as Safety)} className={cn(inputClass, "mt-1")}>
          <option value="pending">Pending</option>
          <option value="passed">Passed</option>
          <option value="flagged">Flagged</option>
        </select>
      </label>
      <label className="block text-xs font-medium text-ink sm:col-span-2">
        Safety notes <span className="font-normal text-muted">(admins only)</span>
        <textarea rows={2} maxLength={1000} value={n} onChange={(e) => setN(e.target.value)} className={cn(inputClass, "mt-1 min-h-20 py-2.5")} placeholder="Police verification seen on…, visited the studio…" />
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-bad sm:col-span-2">
          {error}
        </p>
      )}
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending || !dirty} className={buttonClass("dark", "md")}>
          {pending ? "Saving…" : "Save vetting"}
        </button>
      </div>
    </form>
  );
}
