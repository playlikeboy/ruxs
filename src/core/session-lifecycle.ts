/**
 * One lifecycle for every bookable service: adult sessions (`bookings`), kids
 * classes (`kids_service_bookings`) and workshop seats (`kids_workshop_enrollments`).
 * The tables keep their own status columns; this file maps them to one
 * vocabulary, says who may do what and when, and words it for each party.
 * Pure functions only. Spec: docs/CLASS_PAYMENTS_AND_PAYOUTS.md §3 and §4.
 */

export type SessionKind = "booking" | "kids_booking" | "kids_enrollment";
export type Actor = "household" | "provider" | "admin" | "system";

export type SessionState =
  | "requested" // waiting for the provider to accept
  | "awaiting_payment" // slot held while the household pays online
  | "expired" // nobody acted in time
  | "upcoming" // confirmed, not started
  | "needs_closing" // confirmed, started, outcome not recorded
  | "attended"
  | "no_show"
  | "declined" // the provider said no to a request
  | "cancelled";

export interface SessionSnapshot {
  kind: SessionKind;
  /** The table's own status column (`status` / `booking_status`). */
  status: string;
  /** Workshop seats only: attended, absent or null. */
  attendance?: string | null;
  /** Workshop seats: 00:00 IST on the first day. */
  startsAt: Date;
  endsAt: Date;
  heldUntil?: Date | null;
  confirmedAt?: Date | null;
  cancelledBy?: string | null;
  paymentMode: string; // online, pay_at_session
  paymentStatus: string; // unpaid, paid, refund_due, refunded, pass_redeemed
  collectedAt?: Date | null;
  refundPaise?: number;
}

const OPEN: SessionState[] = ["requested", "awaiting_payment", "upcoming", "needs_closing"];

/** Where a session is right now, from its stored columns and the clock. */
export function sessionState(s: SessionSnapshot, now: Date): SessionState {
  const started = s.startsAt.getTime() <= now.getTime();
  if (s.status === "cancelled") {
    // A provider "no" to a request that was never confirmed reads as declined, not cancelled.
    return s.kind === "kids_booking" && s.cancelledBy === "provider" && !s.confirmedAt ? "declined" : "cancelled";
  }
  if (s.kind === "kids_enrollment") {
    if (s.attendance === "attended") return "attended";
    if (s.attendance === "absent") return "no_show";
    if (s.status === "pending" || s.status === "waitlisted") return "requested";
    return started ? "needs_closing" : "upcoming";
  }
  if (s.status === "done" || s.status === "completed") return "attended";
  if (s.status === "no_show") return "no_show";
  if (s.status === "held") {
    if (s.kind === "booking") return s.heldUntil && s.heldUntil.getTime() > now.getTime() ? "awaiting_payment" : "expired";
    return started ? "expired" : "requested";
  }
  return started ? "needs_closing" : "upcoming";
}

export function isOpenState(state: SessionState): boolean {
  return OPEN.includes(state);
}

/**
 * RUXs holds the household's money for this session: it was paid online.
 * A pass credit is not counted: pass checkout is not built, so RUXs never
 * collected that money and must not owe the provider for it.
 */
export function isPrepaid(s: Pick<SessionSnapshot, "paymentMode" | "paymentStatus">): boolean {
  return s.paymentMode === "online" && s.paymentStatus === "paid";
}

export type SessionAction =
  | "accept"
  | "decline"
  | "cancel"
  | "mark_attended"
  | "mark_no_show"
  | "collect_cash"
  | "expire"
  | "auto_complete"
  | "refund_after_close";

export type Guard = { ok: true } | { ok: false; reason: string };

const no = (reason: string): Guard => ({ ok: false, reason });
const yes: Guard = { ok: true };

/**
 * May `actor` do `action` to this session now? The single transition table.
 * Callers still apply the change with a guarded UPDATE so races win only once.
 */
export function canTransition(s: SessionSnapshot, action: SessionAction, actor: Actor, now: Date): Guard {
  const state = sessionState(s, now);
  const provider = actor === "provider";
  const staff = provider || actor === "admin";
  switch (action) {
    case "accept":
    case "decline":
      if (!provider) return no("Only the provider can answer a request");
      if (state === "expired") return no("This request expired before it was answered");
      return state === "requested" ? yes : no("This request was already answered");
    case "cancel":
      if (actor === "system") return no("Use expire for unanswered sessions");
      if (!isOpenState(state)) return no(state === "expired" ? "This booking already expired" : "This session is already closed");
      if (actor === "admin") return yes;
      if (state === "needs_closing") return no("This session has already started");
      if (provider && state !== "upcoming") return no(state === "requested" ? "Decline the request instead" : "Only a confirmed session can be cancelled");
      return yes;
    case "mark_attended":
    case "mark_no_show":
      if (!staff) return no("Only the provider can record attendance");
      if (state === "upcoming") return no("You can close a session once it has started");
      return state === "needs_closing" ? yes : no("This session is already closed");
    case "collect_cash":
      if (!staff) return no("Only the provider can record cash");
      if (s.paymentMode !== "pay_at_session") return no("This session was paid online");
      if (state !== "attended") return no("Mark the session attended first");
      return s.paymentStatus === "unpaid" ? yes : no("Payment is already recorded");
    case "expire":
      if (actor !== "system" && actor !== "admin") return no("Not allowed");
      return state === "expired" ? yes : no("Nothing to expire");
    case "auto_complete":
      if (actor !== "system") return no("Not allowed");
      if (state !== "needs_closing") return no("Nothing to complete");
      return isPrepaid(s) ? yes : no("Only prepaid sessions complete on their own");
    case "refund_after_close":
      if (actor !== "admin") return no("Only RUXs admin can refund a closed session");
      if (state !== "attended" && state !== "no_show") return no("Only a closed session can be refunded this way");
      return isPrepaid(s) ? yes : no("Nothing was paid to RUXs for this session");
  }
}

/** The stored status each table uses for a closed session. */
export function storedOutcome(kind: SessionKind, outcome: "attended" | "no_show"): string {
  if (kind === "booking") return outcome === "attended" ? "done" : "no_show";
  if (kind === "kids_booking") return outcome === "attended" ? "completed" : "no_show";
  return outcome === "attended" ? "attended" : "absent"; // workshop seats store this in `attendance`
}

/* -------------------------------------------------------------------------- */
/* Payment, as shown to people                                                */
/* -------------------------------------------------------------------------- */

export type PaymentView =
  | "awaiting_payment"
  | "failed"
  | "paid_online"
  | "pass_redeemed"
  | "pay_at_session"
  | "collected_at_session"
  | "nothing_due"
  | "refund_due"
  | "refunded";

/** One payment state for a session, projected from the stored columns (§4). */
export function paymentView(s: SessionSnapshot, now: Date): PaymentView {
  if (s.paymentStatus === "refund_due") return "refund_due";
  if (s.paymentStatus === "refunded") return "refunded";
  if (s.paymentStatus === "pass_redeemed") return "pass_redeemed";
  const state = sessionState(s, now);
  if (s.paymentMode === "online") {
    if (s.paymentStatus === "paid") return "paid_online";
    if (state === "awaiting_payment" || state === "upcoming" || state === "requested") return "awaiting_payment";
    return state === "attended" ? "pay_at_session" : "failed";
  }
  if (s.paymentStatus === "paid") return "collected_at_session";
  return state === "cancelled" || state === "declined" || state === "no_show" || state === "expired" ? "nothing_due" : "pay_at_session";
}

export type Tone = "neutral" | "good" | "warn" | "bad" | "info";

const PAYMENT_WORDS: Record<PaymentView, { household: string; provider: string; tone: Tone }> = {
  awaiting_payment: { household: "Pay to confirm", provider: "Awaiting online payment", tone: "warn" },
  failed: { household: "Payment not completed", provider: "Not paid", tone: "bad" },
  paid_online: { household: "Paid online", provider: "Paid online to RUXs", tone: "good" },
  pass_redeemed: { household: "Paid with a pass", provider: "Paid with a pass", tone: "good" },
  pay_at_session: { household: "Pay at the session", provider: "Collect at the session", tone: "warn" },
  collected_at_session: { household: "Paid at the session", provider: "Collected at the session", tone: "good" },
  nothing_due: { household: "Nothing to pay", provider: "Nothing to collect", tone: "neutral" },
  refund_due: { household: "Refund on its way", provider: "Refund due to the client", tone: "warn" },
  refunded: { household: "Refunded", provider: "Refunded to the client", tone: "neutral" },
};

export function paymentLabel(view: PaymentView, audience: "household" | "provider"): string {
  return PAYMENT_WORDS[view][audience];
}

export function paymentTone(view: PaymentView): Tone {
  return PAYMENT_WORDS[view].tone;
}

/* -------------------------------------------------------------------------- */
/* Status, as shown to people                                                 */
/* -------------------------------------------------------------------------- */

const WHO: Record<string, { household: string; provider: string }> = {
  household: { household: "Cancelled by you", provider: "Cancelled by the client" },
  provider: { household: "Cancelled by the provider", provider: "Cancelled by you" },
  admin: { household: "Cancelled by RUXs", provider: "Cancelled by RUXs" },
  system: { household: "Expired", provider: "Expired" },
};

/** The status in words for one audience. Never colour alone. */
export function stateLabel(s: SessionSnapshot, now: Date, audience: "household" | "provider"): string {
  const state = sessionState(s, now);
  const seat = s.kind === "kids_enrollment";
  switch (state) {
    case "requested":
      return audience === "household" ? "Awaiting provider" : "Needs your approval";
    case "awaiting_payment":
      return audience === "household" ? "Pay to confirm" : "Awaiting payment";
    case "expired":
      return s.kind === "booking" ? "Payment not completed" : audience === "household" ? "Not accepted in time" : "Request expired";
    case "upcoming":
      return seat ? "Seat confirmed" : "Confirmed";
    case "needs_closing":
      return audience === "household" ? (seat ? "Seat confirmed" : "Confirmed") : seat ? "Mark attendance" : "Needs closing";
    case "attended":
      return audience === "household" ? "Completed" : "Attended";
    case "no_show":
      return audience === "household" ? "Missed" : "No-show";
    case "declined":
      return audience === "household" ? "Declined by the provider" : "Declined";
    case "cancelled":
      return WHO[s.cancelledBy ?? ""]?.[audience] ?? "Cancelled";
  }
}

export function stateTone(state: SessionState): Tone {
  if (state === "upcoming" || state === "attended") return "good";
  if (state === "requested" || state === "awaiting_payment" || state === "needs_closing") return "warn";
  if (state === "no_show" || state === "cancelled" || state === "declined") return "bad";
  return "neutral";
}

export interface TimelineInput extends SessionSnapshot {
  createdAt: Date;
  closedAt?: Date | null;
  cancelledAt?: Date | null;
  cancelReason?: string | null;
}

export interface TimelineStep {
  label: string;
  /** When it happened, or when it is expected (the session itself). */
  at?: Date;
}

export interface Timeline {
  steps: TimelineStep[];
  /** Index of the step in progress; steps.length when everything is done. */
  current: number;
  /** Set when the session ended early: the last line, in words. */
  stopped?: string;
}

/**
 * The session's progress for one audience: booked → confirmed → session → done.
 * Done steps carry the time they happened; a cancel stops the list with who and why.
 */
export function sessionTimeline(t: TimelineInput, now: Date, audience: "household" | "provider"): Timeline {
  const state = sessionState(t, now);
  const seat = t.kind === "kids_enrollment";
  const asksFirst = t.kind === "kids_booking";
  const online = t.kind === "booking" && t.paymentMode === "online";
  const first: TimelineStep = { label: seat ? "Seat reserved" : asksFirst ? "Request sent" : "Slot booked", at: t.createdAt };
  const confirm: TimelineStep = {
    label: asksFirst ? (audience === "household" ? "Provider confirmed" : "You confirmed") : online ? "Paid and confirmed" : "Confirmed",
    at: t.confirmedAt ?? undefined,
  };
  const session: TimelineStep = { label: seat ? "Workshop starts" : "Session", at: t.startsAt };
  const done: TimelineStep = { label: seat ? "Attended" : audience === "household" ? "Completed" : "Attended", at: t.closedAt ?? undefined };
  const steps = seat ? [first, session, done] : [first, confirm, session, done];
  const sessionIndex = steps.indexOf(session);

  const reason = t.cancelReason && !/^cancelled by|^declined by/i.test(t.cancelReason) ? ` · ${t.cancelReason}` : "";
  switch (state) {
    case "requested":
      return { steps: [first, { label: audience === "household" ? "Waiting for the provider" : "Accept or decline" }, session, done], current: 1 };
    case "awaiting_payment":
      return { steps: [first, { label: audience === "household" ? "Pay to confirm" : "Waiting for payment" }, session, done], current: 1 };
    case "expired":
      return { steps, current: 1, stopped: stateLabel(t, now, audience) };
    case "upcoming":
      return { steps, current: sessionIndex };
    case "needs_closing":
      // The session time has passed; the open step is recording how it went.
      return { steps: steps.map((s) => (s === done ? { label: audience === "household" ? "Waiting for the provider to close it" : seat ? "Mark attendance" : "Mark attended or no-show" } : s)), current: steps.length - 1 };
    case "attended":
      return { steps, current: steps.length };
    case "no_show":
      return { steps, current: sessionIndex, stopped: audience === "household" ? "Missed" : "No-show" };
    case "declined":
      return { steps, current: 1, stopped: stateLabel(t, now, audience) + reason };
    case "cancelled":
      return { steps, current: t.confirmedAt || seat ? sessionIndex : 1, stopped: stateLabel(t, now, audience) + reason };
  }
}
