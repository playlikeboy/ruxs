import type { SettlementState } from "@/core/provider-ledger";

/** Words and tones for payout, batch and ledger states: one vocabulary for merchant and admin screens. */

type Tone = "neutral" | "good" | "warn" | "bad" | "info";

export const PAYOUT_STATUS: Record<string, { label: string; provider: string; tone: Tone }> = {
  requested: { label: "Requested", provider: "Requested", tone: "warn" },
  draft: { label: "Draft", provider: "Being prepared", tone: "neutral" },
  approved: { label: "Approved", provider: "Approved", tone: "info" },
  processing: { label: "Processing", provider: "Being sent", tone: "info" },
  paid: { label: "Paid", provider: "Paid", tone: "good" },
  failed: { label: "Failed", provider: "Transfer failed", tone: "bad" },
  reversed: { label: "Reversed", provider: "Returned by bank", tone: "bad" },
  rejected: { label: "Not sent", provider: "Not sent", tone: "neutral" },
};

export const BATCH_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "warn" },
  approved: { label: "Approved", tone: "info" },
  processing: { label: "Processing", tone: "info" },
  paid: { label: "Paid", tone: "good" },
  failed: { label: "Failed", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const SCOPE_LABEL: Record<string, string> = {
  all: "All providers",
  classes: "Kids classes",
  sessions: "Trainers, physio, mehndi",
  delivery: "Delivery vendors",
};

export const SETTLEMENT: Record<SettlementState, { label: string; tone: Tone }> = {
  on_hold: { label: "On hold", tone: "warn" },
  available: { label: "Ready for payout", tone: "info" },
  in_payout: { label: "In payout", tone: "info" },
  paid_out: { label: "Paid out", tone: "good" },
};

export const LEDGER_TYPE: Record<string, string> = {
  earning: "Session earning",
  commission: "RUXs fee",
  payment_fee: "Payment fee",
  earning_reversal: "Earning reversed (refund)",
  commission_reversal: "RUXs fee returned",
  payment_fee_reversal: "Payment fee returned",
  payout: "Payout sent",
  payout_reversal: "Payout returned",
  adjustment: "Adjustment",
};

export const CYCLE_LABEL: Record<string, string> = { weekly: "every week", fortnightly: "every two weeks", monthly: "every month" };

export const EVENT_LABEL: Record<string, string> = {
  batch_created: "Batch created",
  batch_cancelled: "Batch cancelled",
  drafted: "Added to the batch",
  dropped: "Left out at approval",
  approved: "Approved",
  processing: "Transfer started",
  paid: "Marked paid",
  failed: "Marked failed",
  reversed: "Reversed",
  rejected: "Removed",
  requested: "Requested by the provider",
};

const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const dayYear = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const dayTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const fmtDay = (d: Date) => day.format(d);
export const fmtDayYear = (d: Date) => dayYear.format(d);
export const fmtDayTime = (d: Date) => dayTime.format(d);

/** "1 – 7 Dec 2026" for a batch period given as IST dates. */
export function fmtPeriod(start: string, end: string): string {
  const a = new Date(`${start}T12:00:00+05:30`);
  const b = new Date(`${end}T12:00:00+05:30`);
  return `${day.format(a)} – ${dayYear.format(b)}`;
}

/** "December 2026" for a YYYY-MM statement month. */
export function fmtMonth(month: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" }).format(new Date(`${month}-15T12:00:00+05:30`));
}

/** The months a statement picker offers: this month and the eleven before it. */
export function recentMonths(today: string, count = 12): string[] {
  const out: string[] = [];
  let [y, m] = today.slice(0, 7).split("-").map(Number) as [number, number];
  for (let i = 0; i < count; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}
