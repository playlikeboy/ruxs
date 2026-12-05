import { formatINR } from "@/core/money";
import { isPrepaid, paymentLabel, paymentView, sessionState, sessionTimeline, stateLabel, stateTone, type TimelineInput } from "@/core/session-lifecycle";
import { Pill, type PillTone } from "@/components/app-ui/pill";
import { StatusSteps } from "@/components/app-ui/status-steps";
import { Notice } from "@/components/app-ui/notice";
import { SummaryList } from "@/components/app-ui/fact-list";
import { TONE, type AppTone } from "@/components/app-ui/tone";
import { cn } from "@/components/ui/cn";

/**
 * A household's view of one session, class or workshop seat: the status in
 * words, the timeline, and what was paid, is due or is coming back.
 * Everything is projected by core/session-lifecycle, so the three kinds read the same.
 */

const whenFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });

export function SessionStatusCard({ session, now, tone = "daily" }: { session: TimelineInput; now: Date; tone?: AppTone }) {
  const state = sessionState(session, now);
  const timeline = sessionTimeline(session, now, "household");
  // A workshop "starts" on a day, not at a time.
  const fmt = (at: Date) => (session.kind === "kids_enrollment" && at.getTime() === session.startsAt.getTime() ? dayFmt.format(at) : whenFmt.format(at));
  // When a booking ended early, say when: the cancel or the no-show mark.
  const endedAt = state === "no_show" ? session.closedAt : session.cancelledAt;
  return (
    <div className={cn("space-y-4 border p-4", TONE[tone].radius, TONE[tone].surface, TONE[tone].border)}>
      <Pill tone={stateTone(state) as PillTone}>{stateLabel(session, now, "household")}</Pill>
      <StatusSteps tone={tone} steps={timeline.steps.map((s) => ({ label: s.label, when: s.at ? fmt(s.at) : undefined }))} current={timeline.current} stopped={timeline.stopped && endedAt ? `${timeline.stopped} · ${whenFmt.format(endedAt)}` : timeline.stopped} />
    </div>
  );
}

/**
 * The money for one session. `chargedPaise` is what the household ends up
 * paying: the price minus anything refunded or on its way back.
 */
export function SessionPayment({ session, pricePaise, lines, now, tone = "daily" }: { session: TimelineInput; pricePaise: number; lines?: { label: string; paise: number }[]; now: Date; tone?: AppTone }) {
  const view = paymentView(session, now);
  const state = sessionState(session, now);
  const refundPaise = view === "refund_due" || view === "refunded" ? Math.min(pricePaise, session.refundPaise && session.refundPaise > 0 ? session.refundPaise : pricePaise) : 0;
  const kept = pricePaise - refundPaise;
  const nothingDue = view === "nothing_due" || view === "failed";
  const total = nothingDue ? 0 : kept;
  const totalLabel = view === "pay_at_session" || view === "awaiting_payment" ? "To pay" : view === "refund_due" || view === "refunded" ? "You pay" : nothingDue ? "To pay" : "Paid";
  const base = lines ?? [{ label: session.kind === "kids_enrollment" ? "Workshop seat" : "Session", paise: pricePaise }];
  const all = refundPaise > 0 ? [...base, { label: view === "refunded" ? "Refunded" : "Refund on its way", paise: -refundPaise }] : base;

  return (
    <div className="space-y-3">
      <SummaryList tone={tone} lines={all} totalLabel={totalLabel} totalPaise={total} note={view === "pay_at_session" && state === "attended" ? "Still to pay the provider" : paymentLabel(view, "household")} />
      {view === "refund_due" && (
        <Notice kind="info" title={`${formatINR(refundPaise)} is coming back to you`}>
          RUXs returns it to the way you paid. {kept > 0 ? `${formatINR(kept)} is kept ${state === "no_show" ? "for the missed session" : "as the late cancellation charge"}.` : "Nothing is charged for this booking."}
        </Notice>
      )}
      {view === "refunded" && (
        <Notice kind="good" title={`${formatINR(refundPaise)} refunded`}>
          It was returned to the way you paid.
        </Notice>
      )}
      {isPrepaid(session) && state === "cancelled" && session.cancelledBy === "household" && (
        <Notice kind="warn" title="Cancelled after the free-cancellation time">
          The late cancellation charge of {formatINR(pricePaise)} applies, so no refund is due.
        </Notice>
      )}
      {isPrepaid(session) && state === "no_show" && <Notice kind="warn" title="Marked as missed">The provider recorded that nobody came, so the session is charged.</Notice>}
    </div>
  );
}
