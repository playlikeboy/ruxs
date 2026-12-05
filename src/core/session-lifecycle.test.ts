import { describe, it, expect } from "bun:test";
import { canTransition, isPrepaid, paymentLabel, paymentView, sessionState, sessionTimeline, stateLabel, storedOutcome, type SessionSnapshot } from "./session-lifecycle";
import { istDateTime } from "./time";

const NOW = istDateTime("2026-12-10", "12:00");
const hours = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

function snap(over: Partial<SessionSnapshot> = {}): SessionSnapshot {
  return { kind: "kids_booking", status: "confirmed", startsAt: hours(24), endsAt: hours(25), paymentMode: "pay_at_session", paymentStatus: "unpaid", confirmedAt: hours(-1), ...over };
}

describe("sessionState", () => {
  it("maps adult bookings", () => {
    expect(sessionState(snap({ kind: "booking", status: "held", heldUntil: hours(0.2) }), NOW)).toBe("awaiting_payment");
    expect(sessionState(snap({ kind: "booking", status: "held", heldUntil: hours(-0.1) }), NOW)).toBe("expired");
    expect(sessionState(snap({ kind: "booking", status: "held", heldUntil: null }), NOW)).toBe("expired");
    expect(sessionState(snap({ kind: "booking" }), NOW)).toBe("upcoming");
    expect(sessionState(snap({ kind: "booking", startsAt: hours(-1) }), NOW)).toBe("needs_closing");
    expect(sessionState(snap({ kind: "booking", status: "done" }), NOW)).toBe("attended");
    expect(sessionState(snap({ kind: "booking", status: "no_show" }), NOW)).toBe("no_show");
    expect(sessionState(snap({ kind: "booking", status: "cancelled", cancelledBy: "provider", confirmedAt: null }), NOW)).toBe("cancelled");
  });

  it("maps kids sessions: a request, its expiry and a provider's no", () => {
    expect(sessionState(snap({ status: "held", confirmedAt: null }), NOW)).toBe("requested");
    expect(sessionState(snap({ status: "held", confirmedAt: null, startsAt: hours(-0.01) }), NOW)).toBe("expired");
    expect(sessionState(snap({ status: "completed" }), NOW)).toBe("attended");
    expect(sessionState(snap({ status: "no_show" }), NOW)).toBe("no_show");
    expect(sessionState(snap({ status: "cancelled", cancelledBy: "provider", confirmedAt: null }), NOW)).toBe("declined");
    expect(sessionState(snap({ status: "cancelled", cancelledBy: "provider" }), NOW)).toBe("cancelled");
    expect(sessionState(snap({ status: "cancelled", cancelledBy: "household", confirmedAt: null }), NOW)).toBe("cancelled");
  });

  it("starts exactly at the start instant", () => {
    expect(sessionState(snap({ startsAt: NOW }), NOW)).toBe("needs_closing");
    expect(sessionState(snap({ startsAt: new Date(NOW.getTime() + 1) }), NOW)).toBe("upcoming");
  });

  it("maps workshop seats by attendance and the IST start day", () => {
    const seat = (over: Partial<SessionSnapshot> = {}) => snap({ kind: "kids_enrollment", startsAt: istDateTime("2026-12-11", "00:00"), endsAt: istDateTime("2026-12-13", "00:00"), ...over });
    expect(sessionState(seat(), NOW)).toBe("upcoming");
    // 23:59 IST the evening before is still "upcoming"; 00:00 IST on the day is not.
    expect(sessionState(seat(), istDateTime("2026-12-10", "23:59"))).toBe("upcoming");
    expect(sessionState(seat(), istDateTime("2026-12-11", "00:00"))).toBe("needs_closing");
    expect(sessionState(seat({ attendance: "attended" }), NOW)).toBe("attended");
    expect(sessionState(seat({ attendance: "absent" }), NOW)).toBe("no_show");
    expect(sessionState(seat({ status: "cancelled", cancelledBy: "household" }), NOW)).toBe("cancelled");
    expect(sessionState(seat({ status: "waitlisted" }), NOW)).toBe("requested");
  });
});

describe("canTransition", () => {
  const ok = (s: SessionSnapshot, a: Parameters<typeof canTransition>[1], who: Parameters<typeof canTransition>[2]) => canTransition(s, a, who, NOW).ok;

  it("only the provider answers a request, and only before it starts", () => {
    const request = snap({ status: "held", confirmedAt: null });
    expect(ok(request, "accept", "provider")).toBe(true);
    expect(ok(request, "decline", "provider")).toBe(true);
    expect(ok(request, "accept", "household")).toBe(false);
    expect(ok(request, "accept", "admin")).toBe(false);
    expect(ok(snap({ status: "held", confirmedAt: null, startsAt: hours(-1) }), "accept", "provider")).toBe(false);
    expect(ok(snap(), "accept", "provider")).toBe(false);
  });

  it("households cancel before the start; providers cancel confirmed sessions; admin any open one", () => {
    expect(ok(snap({ status: "held", confirmedAt: null }), "cancel", "household")).toBe(true);
    expect(ok(snap(), "cancel", "household")).toBe(true);
    expect(ok(snap({ startsAt: hours(-1) }), "cancel", "household")).toBe(false);
    expect(ok(snap(), "cancel", "provider")).toBe(true);
    expect(ok(snap({ status: "held", confirmedAt: null }), "cancel", "provider")).toBe(false);
    expect(ok(snap({ startsAt: hours(-1) }), "cancel", "provider")).toBe(false);
    expect(ok(snap({ startsAt: hours(-1) }), "cancel", "admin")).toBe(true);
    expect(ok(snap({ status: "completed" }), "cancel", "admin")).toBe(false);
    expect(ok(snap({ status: "cancelled" }), "cancel", "household")).toBe(false);
    expect(ok(snap(), "cancel", "system")).toBe(false);
  });

  it("attendance is recorded once, after the start, by the provider or admin", () => {
    const started = snap({ startsAt: hours(-1) });
    expect(ok(started, "mark_attended", "provider")).toBe(true);
    expect(ok(started, "mark_no_show", "admin")).toBe(true);
    expect(ok(started, "mark_attended", "household")).toBe(false);
    expect(ok(snap(), "mark_attended", "provider")).toBe(false);
    expect(ok(snap({ status: "completed", startsAt: hours(-1) }), "mark_attended", "provider")).toBe(false);
    expect(ok(snap({ status: "no_show", startsAt: hours(-1) }), "mark_no_show", "provider")).toBe(false);
  });

  it("cash is collected only on attended pay-at-session classes not yet paid", () => {
    const attended = snap({ status: "completed", startsAt: hours(-2) });
    expect(ok(attended, "collect_cash", "provider")).toBe(true);
    expect(ok({ ...attended, paymentStatus: "paid" }, "collect_cash", "provider")).toBe(false);
    expect(ok({ ...attended, paymentMode: "online" }, "collect_cash", "provider")).toBe(false);
    expect(ok(snap({ startsAt: hours(-2) }), "collect_cash", "provider")).toBe(false);
    expect(ok(attended, "collect_cash", "household")).toBe(false);
  });

  it("the system expires and auto-completes; admin refunds closed prepaid sessions", () => {
    expect(ok(snap({ status: "held", confirmedAt: null, startsAt: hours(-1) }), "expire", "system")).toBe(true);
    expect(ok(snap({ status: "held", confirmedAt: null }), "expire", "system")).toBe(false);
    const prepaid = snap({ startsAt: hours(-80), endsAt: hours(-79), paymentMode: "online", paymentStatus: "paid" });
    expect(ok(prepaid, "auto_complete", "system")).toBe(true);
    expect(ok(prepaid, "auto_complete", "provider")).toBe(false);
    expect(ok(snap({ startsAt: hours(-80) }), "auto_complete", "system")).toBe(false);
    expect(ok({ ...prepaid, status: "completed" }, "refund_after_close", "admin")).toBe(true);
    expect(ok({ ...prepaid, status: "completed" }, "refund_after_close", "provider")).toBe(false);
    expect(ok({ ...prepaid, status: "completed", paymentStatus: "refunded" }, "refund_after_close", "admin")).toBe(false);
    expect(ok(snap({ status: "completed", paymentStatus: "paid" }), "refund_after_close", "admin")).toBe(false);
  });
});

describe("payment", () => {
  it("knows what is prepaid", () => {
    expect(isPrepaid({ paymentMode: "online", paymentStatus: "paid" })).toBe(true);
    // Pass checkout is not built: RUXs holds no money for a redeemed credit.
    expect(isPrepaid({ paymentMode: "pay_at_session", paymentStatus: "pass_redeemed" })).toBe(false);
    expect(isPrepaid({ paymentMode: "pay_at_session", paymentStatus: "paid" })).toBe(false);
    expect(isPrepaid({ paymentMode: "online", paymentStatus: "unpaid" })).toBe(false);
    expect(isPrepaid({ paymentMode: "online", paymentStatus: "refund_due" })).toBe(false);
  });

  it("projects one state per session", () => {
    expect(paymentView(snap({ kind: "booking", status: "held", heldUntil: hours(0.1), paymentMode: "online" }), NOW)).toBe("awaiting_payment");
    expect(paymentView(snap({ kind: "booking", status: "held", heldUntil: hours(-1), paymentMode: "online" }), NOW)).toBe("failed");
    expect(paymentView(snap({ paymentMode: "online", paymentStatus: "paid" }), NOW)).toBe("paid_online");
    expect(paymentView(snap(), NOW)).toBe("pay_at_session");
    expect(paymentView(snap({ status: "completed", paymentStatus: "paid" }), NOW)).toBe("collected_at_session");
    expect(paymentView(snap({ status: "completed" }), NOW)).toBe("pay_at_session");
    expect(paymentView(snap({ status: "no_show" }), NOW)).toBe("nothing_due");
    expect(paymentView(snap({ status: "cancelled" }), NOW)).toBe("nothing_due");
    expect(paymentView(snap({ status: "cancelled", paymentStatus: "refund_due" }), NOW)).toBe("refund_due");
    expect(paymentView(snap({ status: "cancelled", paymentStatus: "refunded" }), NOW)).toBe("refunded");
    expect(paymentView(snap({ paymentStatus: "pass_redeemed" }), NOW)).toBe("pass_redeemed");
    expect(paymentLabel("pay_at_session", "household")).toBe("Pay at the session");
    expect(paymentLabel("pay_at_session", "provider")).toBe("Collect at the session");
  });
});

describe("words and timeline", () => {
  it("says who cancelled, to each side", () => {
    const byParent = snap({ status: "cancelled", cancelledBy: "household" });
    expect(stateLabel(byParent, NOW, "household")).toBe("Cancelled by you");
    expect(stateLabel(byParent, NOW, "provider")).toBe("Cancelled by the client");
    const byProvider = snap({ status: "cancelled", cancelledBy: "provider" });
    expect(stateLabel(byProvider, NOW, "household")).toBe("Cancelled by the provider");
    expect(stateLabel(byProvider, NOW, "provider")).toBe("Cancelled by you");
    expect(stateLabel(snap({ status: "cancelled", cancelledBy: null }), NOW, "household")).toBe("Cancelled");
    expect(stateLabel(snap({ status: "cancelled", cancelledBy: "provider", confirmedAt: null }), NOW, "household")).toBe("Declined by the provider");
    expect(stateLabel(snap({ startsAt: hours(-1) }), NOW, "provider")).toBe("Needs closing");
    expect(stateLabel(snap({ startsAt: hours(-1) }), NOW, "household")).toBe("Confirmed");
  });

  it("walks request → confirmed → session → completed", () => {
    const base = { createdAt: hours(-48), closedAt: null, cancelledAt: null, cancelReason: null };
    const requested = sessionTimeline({ ...snap({ status: "held", confirmedAt: null }), ...base }, NOW, "household");
    expect(requested.current).toBe(1);
    expect(requested.steps[1]!.label).toBe("Waiting for the provider");
    const upcoming = sessionTimeline({ ...snap(), ...base }, NOW, "household");
    expect(upcoming.steps.map((s) => s.label)).toEqual(["Request sent", "Provider confirmed", "Session", "Completed"]);
    expect(upcoming.current).toBe(2);
    const done = sessionTimeline({ ...snap({ status: "completed", startsAt: hours(-3) }), ...base, closedAt: hours(-1) }, NOW, "provider");
    expect(done.current).toBe(done.steps.length);
    expect(done.steps.at(-1)).toEqual({ label: "Attended", at: hours(-1) });
    expect(done.stopped).toBeUndefined();
  });

  it("stops early with who and why", () => {
    const base = { createdAt: hours(-48), closedAt: null, cancelledAt: hours(-2) };
    const declined = sessionTimeline({ ...snap({ status: "cancelled", cancelledBy: "provider", confirmedAt: null }), ...base, cancelReason: "Fully booked that week" }, NOW, "household");
    expect(declined.stopped).toBe("Declined by the provider · Fully booked that week");
    expect(declined.current).toBe(1);
    const cancelled = sessionTimeline({ ...snap({ status: "cancelled", cancelledBy: "household" }), ...base, cancelReason: "Cancelled by guardian" }, NOW, "provider");
    expect(cancelled.stopped).toBe("Cancelled by the client");
    expect(cancelled.current).toBe(2);
    const missed = sessionTimeline({ ...snap({ status: "no_show", startsAt: hours(-3) }), ...base, cancelReason: null }, NOW, "household");
    expect(missed.stopped).toBe("Missed");
  });

  it("stores each table's own outcome word", () => {
    expect(storedOutcome("booking", "attended")).toBe("done");
    expect(storedOutcome("kids_booking", "attended")).toBe("completed");
    expect(storedOutcome("kids_booking", "no_show")).toBe("no_show");
    expect(storedOutcome("kids_enrollment", "no_show")).toBe("absent");
  });
});
