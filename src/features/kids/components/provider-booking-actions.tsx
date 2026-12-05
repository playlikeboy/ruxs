"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { providerKidsBookingAction, workshopAttendanceAction } from "@/features/kids/actions";

type Action = "accept" | "decline" | "completed" | "no_show" | "cancelled" | "collect_cash";

const DONE_TOAST: Record<Action, string> = {
  accept: "Booking accepted. The parent can see it is confirmed.",
  decline: "Request declined",
  completed: "Marked done",
  no_show: "Marked no-show",
  cancelled: "Session cancelled",
  collect_cash: "Payment recorded as collected",
};

const btn = "inline-flex min-h-11 items-center justify-center rounded-control px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";
const good = `${btn} bg-good text-white`;
const quiet = `${btn} border border-line bg-surface text-ink`;

/**
 * Provider controls for one kids session, keyed off the calendar status:
 * requested → Accept / Decline; confirmed → Cancel (before the start) or
 * Done / No-show (after it); done with the fee still due → Mark payment collected.
 * `paymentStatus` and `paymentMode` are the stored columns; without them the
 * component behaves as before (Done marks a cash class as paid).
 */
export function KidsBookingActions({
  slug,
  bookingId,
  status,
  started,
  paymentMode = "pay_at_session",
  paymentStatus,
}: {
  slug: string;
  bookingId: string;
  status: string;
  started: boolean;
  paymentMode?: string;
  paymentStatus?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = (action: Action, cashCollected?: boolean) => {
    let reason: string | undefined;
    if (action === "decline" || action === "cancelled") {
      const r = window.prompt(action === "decline" ? "Reason for declining (shown to the parent):" : "Reason for cancelling (shown to the parent):");
      if (r === null) return;
      reason = r.trim() || undefined;
    }
    if (action === "no_show" && !window.confirm("Mark this child as a no-show?")) return;
    startTransition(async () => {
      const res = await providerKidsBookingAction({ slug, bookingId, action, reason, cashCollected });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(action === "completed" && cashCollected === false ? "Marked done. Payment still due." : DONE_TOAST[action]);
        router.refresh();
      }
    });
  };

  if (status === "requested") {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => run("accept")} className={good}>Accept</button>
        <button type="button" disabled={pending} onClick={() => run("decline")} className={`${quiet} text-bad`}>Decline</button>
      </div>
    );
  }
  if ((status === "done" || status === "completed") && paymentMode !== "online" && paymentStatus === "unpaid") {
    return (
      <button type="button" disabled={pending} onClick={() => run("collect_cash")} className={good}>
        Mark payment collected
      </button>
    );
  }
  if (status !== "confirmed") return null;
  if (!started) {
    return <button type="button" disabled={pending} onClick={() => run("cancelled")} className={`${quiet} text-bad`}>Cancel</button>;
  }
  const cashClass = paymentMode !== "online" && paymentStatus === "unpaid";
  return (
    <div className="flex flex-wrap gap-2">
      {cashClass ? (
        <>
          <button type="button" disabled={pending} onClick={() => run("completed", true)} className={good}>Done, paid</button>
          <button type="button" disabled={pending} onClick={() => run("completed", false)} className={quiet}>Done, not paid yet</button>
        </>
      ) : (
        <button type="button" disabled={pending} onClick={() => run("completed")} className={good}>Done</button>
      )}
      <button type="button" disabled={pending} onClick={() => run("no_show")} className={quiet}>No-show</button>
    </div>
  );
}

/**
 * Attendance for one workshop seat, from the workshop's first day: Attended /
 * Absent, then Mark fee collected when an attended seat was left unpaid.
 */
export function WorkshopSeatActions({
  slug,
  enrollmentId,
  started,
  attendance,
  paymentMode,
  paymentStatus,
}: {
  slug: string;
  enrollmentId: string;
  started: boolean;
  attendance: string | null;
  paymentMode: string;
  paymentStatus: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const run = (action: "attended" | "absent" | "collect_cash", cashCollected?: boolean) =>
    startTransition(async () => {
      const res = await workshopAttendanceAction({ slug, enrollmentId, action, cashCollected });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(action === "attended" ? "Marked attended" : action === "absent" ? "Marked absent" : "Fee recorded as collected");
        router.refresh();
      }
    });

  if (attendance === "attended" && paymentMode !== "online" && paymentStatus === "unpaid") {
    return (
      <button type="button" disabled={pending} onClick={() => run("collect_cash")} className={good}>
        Mark fee collected
      </button>
    );
  }
  if (attendance || !started) return null;
  const cashSeat = paymentMode !== "online" && paymentStatus === "unpaid";
  return (
    <div className="flex flex-wrap gap-2">
      {cashSeat ? (
        <>
          <button type="button" disabled={pending} onClick={() => run("attended", true)} className={good}>Attended, paid</button>
          <button type="button" disabled={pending} onClick={() => run("attended", false)} className={quiet}>Attended, not paid yet</button>
        </>
      ) : (
        <button type="button" disabled={pending} onClick={() => run("attended")} className={good}>Attended</button>
      )}
      <button type="button" disabled={pending} onClick={() => run("absent")} className={quiet}>Absent</button>
    </div>
  );
}
