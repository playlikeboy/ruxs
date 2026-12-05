"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Phone, XCircle } from "lucide-react";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { inputClass } from "@/components/ui/field";
import { adminUpdateApplication } from "@/features/applications/actions";
import { AdminDialog } from "@/features/admin/components/admin-dialog";

// Same words as the Applications tabs ("Called", not the stored "contacted").
const STATUS_LABEL: Record<string, string> = { new: "New", contacted: "Called", approved: "Approved", rejected: "Rejected" };

const STATUS_STYLE: Record<string, string> = {
  new: "bg-butter text-warn",
  contacted: "bg-sky text-ink",
  approved: "bg-mint text-good",
  rejected: "bg-bg text-muted",
};

export type ApplicationRowData = {
  id: string;
  businessName: string;
  ownerName: string;
  phone: string;
  email: string | null;
  categoryLabel: string | null;
  area: string;
  city: string;
  details: string | null;
  status: string;
  adminNotes: string | null;
  vendorId: string | null;
  createdAt: string;
  /** Other applications from the same phone number. */
  otherApplications: number;
  /** Stores already using this phone number. */
  existingVendors: { id: string; name: string; status: string }[];
};

/** One application: call, note what happened, then approve (creates store + login), reject with a reason, or reopen. */
export function ApplicationRow({ a }: { a: ApplicationRowData }) {
  const router = useRouter();
  const [notes, setNotes] = useState(a.adminNotes ?? "");
  const [savedNotes, setSavedNotes] = useState(a.adminNotes ?? "");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = notes.trim() !== savedNotes.trim();

  const update = (patch: { status?: "new" | "contacted" | "rejected"; adminNotes?: string; reason?: string }, done: string, onError: (e: string) => void = (e) => toast.error(e)) =>
    startTransition(async () => {
      // Unsaved notes travel with a status change, so a tap on "Mark called" never drops what was typed.
      const res = await adminUpdateApplication({ id: a.id, ...(dirty ? { adminNotes: notes } : {}), ...patch });
      if (!res.ok) {
        onError(res.error);
        return;
      }
      setNotes(res.adminNotes);
      setSavedNotes(res.adminNotes);
      setRejecting(false);
      setReason("");
      setError(null);
      toast.success(done);
      router.refresh();
    });

  const approved = a.status === "approved" && a.vendorId;

  return (
    <li className="space-y-3 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold text-ink">{a.businessName}</h2>
          <p className="text-sm text-muted">
            {a.categoryLabel ?? "Other"} · {a.area}, {a.city} · {a.ownerName} · applied {new Date(a.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
          </p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", STATUS_STYLE[a.status])}>{STATUS_LABEL[a.status] ?? a.status}</span>
      </div>

      {(a.otherApplications > 0 || a.existingVendors.length > 0) && (
        <div className="rounded-[12px] bg-butter px-3 py-2 text-sm text-warn">
          <p className="font-semibold">Possible duplicate</p>
          <ul className="mt-0.5 space-y-0.5">
            {a.otherApplications > 0 && (
              <li>
                {a.otherApplications} other {a.otherApplications === 1 ? "application" : "applications"} from this number.{" "}
                <Link href={`/admin/applications?status=all&q=${encodeURIComponent(a.phone)}`} className="font-semibold underline">
                  Show all
                </Link>
              </li>
            )}
            {a.existingVendors.map((v) => (
              <li key={v.id}>
                This number is already on{" "}
                <Link href={`/admin/vendors/${v.id}`} className="font-semibold underline">
                  {v.name}
                </Link>{" "}
                ({v.status}).
              </li>
            ))}
          </ul>
        </div>
      )}

      {a.details && <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink">{a.details}</p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <a href={`tel:${a.phone}`} className={buttonClass("secondary", "md", "font-mono")}>
          <Phone className="h-4 w-4" aria-hidden="true" /> {a.phone}
        </a>
        {a.email && (
          <a href={`mailto:${a.email}`} className="inline-flex min-h-11 items-center break-all rounded-[4px] text-sm text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            {a.email}
          </a>
        )}
      </div>

      <div>
        <label className="block text-xs font-medium text-muted" htmlFor={`notes-${a.id}`}>
          Call notes <span className="font-normal">(admins only)</span>
        </label>
        <textarea
          id={`notes-${a.id}`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          maxLength={1000}
          placeholder="Spoke on… verified address… documents seen…"
          className={cn(inputClass, "mt-1 min-h-20 py-2.5")}
        />
        <div className="mt-1 flex min-h-11 flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted" aria-live="polite">
            {dirty ? "Unsaved changes" : savedNotes ? "Notes saved" : ""}
          </span>
          {dirty && (
            <button type="button" disabled={pending} onClick={() => update({ adminNotes: notes }, "Notes saved")} className={buttonClass("dark", "md")}>
              {pending ? "Saving…" : "Save notes"}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {approved ? (
          <Link href={`/admin/vendors/${a.vendorId}?tab=team`} className={buttonClass("dark", "md")}>
            Open store &amp; login
          </Link>
        ) : (
          <>
            {a.status !== "rejected" && (
              <Link href={`/admin/vendors/new?application=${a.id}`} className={buttonClass("primary", "md")}>
                Approve &amp; create store
              </Link>
            )}
            {a.status === "new" && (
              <button type="button" disabled={pending} onClick={() => update({ status: "contacted" }, "Marked as called")} className={buttonClass("secondary", "md")}>
                Mark called
              </button>
            )}
            {a.status === "contacted" && (
              <button type="button" disabled={pending} onClick={() => update({ status: "new" }, "Moved back to New")} className={buttonClass("secondary", "md")}>
                Back to New
              </button>
            )}
            {a.status === "rejected" && (
              <button type="button" disabled={pending} onClick={() => update({ status: "new" }, "Reopened")} className={buttonClass("secondary", "md")}>
                Reopen
              </button>
            )}
            {a.status !== "rejected" && (
              <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={buttonClass("danger", "md")}>
                Reject
              </button>
            )}
          </>
        )}
      </div>

      <AdminDialog
        open={rejecting}
        onClose={() => {
          setRejecting(false);
          setError(null);
        }}
        busy={pending}
        icon={<XCircle className="h-5 w-5" />}
        title={`Reject ${a.businessName}?`}
        description="The applicant is not told automatically. You can reopen it later."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 3) {
              setError("Say why it is rejected (at least 3 characters)");
              return;
            }
            update({ status: "rejected", reason: reason.trim() }, "Application rejected", setError);
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor={`reject-${a.id}`} className="block text-sm font-medium text-ink">
              Reason <span className="font-normal text-muted">(added to the call notes)</span>
            </label>
            <textarea id={`reject-${a.id}`} autoFocus rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Outside our areas, duplicate, could not reach, not a real business…" className={cn(inputClass, "min-h-24 py-2.5")} />
          </div>
          {error && (
            <p role="alert" className="text-sm font-medium text-bad">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => setRejecting(false)} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={pending} className={buttonClass("danger", "md")}>
              {pending ? "Rejecting…" : "Reject application"}
            </button>
          </div>
        </form>
      </AdminDialog>
    </li>
  );
}
