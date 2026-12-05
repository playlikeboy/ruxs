/**
 * The provider's words for a session's payment, from the columns the calendar
 * already carries. `status` is the calendar status (confirmed, done, no_show, cancelled…).
 * Same vocabulary as core/session-lifecycle paymentLabel; kept apart because
 * the calendar has no full snapshot.
 */
export function providerPaymentText(p: { paymentMode: string; paymentStatus: string; status: string }): { text: string; tone: "neutral" | "good" | "warn" | "bad" } {
  if (p.paymentStatus === "refund_due") return { text: "Refund due to the client. RUXs sends it.", tone: "warn" };
  if (p.paymentStatus === "refunded") return { text: "Refunded to the client", tone: "neutral" };
  if (p.paymentStatus === "pass_redeemed") return { text: "Paid with a pass", tone: "good" };
  if (p.paymentMode === "online") {
    if (p.paymentStatus === "paid") return p.status === "done" || p.status === "no_show" ? { text: "Paid online. In your earnings.", tone: "good" } : { text: "Paid online. Reaches your earnings when you close the session.", tone: "good" };
    return { text: "Online payment not completed", tone: "warn" };
  }
  if (p.paymentStatus === "paid") return { text: "Collected at the session", tone: "good" };
  if (p.status === "done") return { text: "Payment still due from the client", tone: "warn" };
  if (p.status === "cancelled" || p.status === "no_show" || p.status === "expired") return { text: "Nothing due", tone: "neutral" };
  return { text: "Pay at session. You collect it.", tone: "neutral" };
}

/** A closed pay-at-session booking whose fee has not been recorded as collected. */
export function cashStillDue(p: { paymentMode: string; paymentStatus: string; status: string }): boolean {
  return p.status === "done" && p.paymentMode !== "online" && p.paymentStatus === "unpaid";
}
