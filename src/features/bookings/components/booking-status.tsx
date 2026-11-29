import { Pill, type PillTone } from "@/components/app-ui/pill";

const LABEL: Record<string, { text: string; tone: string }> = {
  held: { text: "Awaiting payment", tone: "bg-butter text-warn" },
  confirmed: { text: "Confirmed", tone: "bg-sky text-ink" },
  done: { text: "Completed", tone: "bg-mint text-good" },
  no_show: { text: "Missed", tone: "bg-blush text-bad" },
  cancelled: { text: "Cancelled", tone: "bg-neutral-100 text-muted" },
};

/** Merchant and admin chip (DESIGN.md). Household screens use BookingStatusPill. */
export function BookingStatus({ status }: { status: string }) {
  const s = LABEL[status] ?? { text: status, tone: "bg-neutral-100 text-muted" };
  return <span className={"inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold " + s.tone}>{s.text}</span>;
}

const PILL_TONE: Record<string, PillTone> = {
  held: "warn",
  confirmed: "good",
  done: "neutral",
  no_show: "bad",
  cancelled: "bad",
};

/** Household booking status as a kit Pill (word + colour). */
export function BookingStatusPill({ status }: { status: string }) {
  return <Pill tone={PILL_TONE[status] ?? "neutral"}>{LABEL[status]?.text ?? status}</Pill>;
}

/**
 * The booking's progress for StatusSteps: booked, confirmed, session.
 * `current` is the step in progress; `stopped` ends it early (cancelled, missed).
 */
export function bookingSteps(status: string, sessionWhen?: string): { steps: { label: string; when?: string }[]; current: number; stopped?: string } {
  const steps = [{ label: "Slot booked" }, { label: "Confirmed" }, { label: "Session", when: sessionWhen }];
  switch (status) {
    case "held":
      return { steps: [steps[0]!, { label: "Pay to confirm" }, steps[2]!], current: 1 };
    case "confirmed":
      return { steps, current: 2 };
    case "done":
      return { steps: [steps[0]!, steps[1]!, { label: "Session done", when: sessionWhen }], current: 3 };
    case "no_show":
      return { steps, current: 2, stopped: "Missed" };
    case "cancelled":
      return { steps, current: 1, stopped: "Cancelled" };
    default:
      return { steps, current: 0 };
  }
}

export const PAYMENT_LABEL: Record<string, string> = {
  unpaid: "Not paid",
  paid: "Paid",
  refund_due: "Refund on its way",
  refunded: "Refunded",
};
