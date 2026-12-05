/** Date and time text for the admin console. Always India time, whatever the server or browser zone. */
const dateTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dateTimeYear = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/** "5 Dec, 3:10 pm" */
export function istDateTimeLabel(d: Date | string): string {
  return dateTime.format(new Date(d));
}

/** "5 Dec 2026, 3:10 pm" */
export function istDateTimeYearLabel(d: Date | string): string {
  return dateTimeYear.format(new Date(d));
}

/** "5 Dec 2026" */
export function istDateLabel(d: Date | string): string {
  return date.format(new Date(d));
}

/** "2026-11" → "Nov 2026" */
export function periodLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return period;
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

const PAYMENT_MODE: Record<string, string> = { cod: "Pay on delivery", monthly_bill: "Monthly bill", online: "Online", pay_at_session: "Pay at session" };
const PAYMENT_STATUS: Record<string, string> = { unpaid: "Unpaid", paid: "Paid", refund_due: "Refund due", refunded: "Refunded", pass_redeemed: "Pass used" };

export function paymentModeLabel(mode: string): string {
  return PAYMENT_MODE[mode] ?? mode;
}

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS[status] ?? status.replaceAll("_", " ");
}
