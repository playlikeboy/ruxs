"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cancelMyBooking, collectBookingCash, markBooking } from "@/features/bookings/actions";
import { actionClass } from "@/components/app-ui/tone";

/** Cancels the household's own session. Defaults to the kit's full-width danger button. */
export function CancelBookingButton({ bookingId, className, confirmText }: { bookingId: string; className?: string; /** What cancelling costs right now, from the server. */ confirmText?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() => {
        if (!window.confirm(confirmText ?? "Cancel this session? If you paid online, the refund goes back to you.")) return;
        startTransition(async () => {
          const res = await cancelMyBooking({ bookingId });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success(res.refundPaise > 0 ? "Session cancelled. Your refund is on its way." : "Session cancelled");
            router.refresh();
          }
        });
      }}
      className={className ?? actionClass("daily", "danger", "w-full")}
    >
      {pending ? "Cancelling…" : "Cancel session"}
    </button>
  );
}

const act = "inline-flex min-h-11 items-center justify-center rounded-control px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";
const actGood = `${act} bg-good text-white`;
const actQuiet = `${act} border border-line bg-surface text-ink`;

/**
 * Provider closes a session after it starts, or cancels it before. For a
 * pay-at-session booking "done" also says whether the fee was collected.
 */
export function SessionActions({ slug, bookingId, started, payAtSession = false }: { slug: string; bookingId: string; started: boolean; payAtSession?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const run = (outcome: "done" | "no_show" | "cancelled", cashCollected?: boolean) => {
    let reason: string | undefined;
    if (outcome === "cancelled") {
      const r = window.prompt("Reason for cancelling (shown to the client):");
      if (r === null) return;
      reason = r || undefined;
    }
    if (outcome === "no_show" && !window.confirm("Mark this client as a no-show?")) return;
    startTransition(async () => {
      const res = await markBooking({ slug, bookingId, outcome, reason, cashCollected });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(outcome === "done" ? (cashCollected === false ? "Marked done. Payment still due." : "Marked done") : outcome === "no_show" ? "Marked no-show" : "Session cancelled");
        router.refresh();
      }
    });
  };
  return (
    <div className="flex flex-wrap gap-2">
      {started ? (
        <>
          {payAtSession ? (
            <>
              <button type="button" disabled={pending} onClick={() => run("done", true)} className={actGood}>Done, paid</button>
              <button type="button" disabled={pending} onClick={() => run("done", false)} className={actQuiet}>Done, not paid yet</button>
            </>
          ) : (
            <button type="button" disabled={pending} onClick={() => run("done")} className={actGood}>Done</button>
          )}
          <button type="button" disabled={pending} onClick={() => run("no_show")} className={actQuiet}>No-show</button>
        </>
      ) : (
        <button type="button" disabled={pending} onClick={() => run("cancelled")} className={`${actQuiet} text-bad`}>Cancel</button>
      )}
    </div>
  );
}

/** Records the fee for a closed pay-at-session booking as collected. */
export function CollectCashButton({ slug, bookingId }: { slug: string; bookingId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={actGood}
      onClick={() =>
        startTransition(async () => {
          const res = await collectBookingCash({ slug, bookingId });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Payment recorded as collected");
            router.refresh();
          }
        })
      }
    >
      {pending ? "Saving…" : "Mark payment collected"}
    </button>
  );
}
