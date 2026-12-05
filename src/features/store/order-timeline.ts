import { formatINR } from "@/core/money";
import { STORE_STATUS_LABELS, type StoreOrderStatus, type StorePaymentMode } from "@/core/store";

/**
 * One order's history as a single list: status moves, payments, partner
 * hand-offs, notes, the return and the refund, each with when it happened and
 * who did it. Pure: the page passes in what it already loaded.
 */

export type TimelineTone = "neutral" | "good" | "warn" | "bad";

export interface OrderTimelineEvent {
  key: string;
  at: Date;
  title: string;
  detail: string | null;
  /** "Household", "System", a team member's name, or null when nobody is recorded. */
  actor: string | null;
  tone: TimelineTone;
}

export interface OrderTimelineInput {
  order: {
    paymentMode: StorePaymentMode;
    totalPaise: number;
    createdAt: Date;
    placedAt: Date | null;
    packedAt: Date | null;
    shippedAt: Date | null;
    deliveredAt: Date | null;
    cancelledAt: Date | null;
    returnedAt: Date | null;
    cancelReason: string | null;
  };
  payments: { id: string; status: "created" | "paid" | "failed"; amountPaise: number; failureReason: string | null; refundId: string | null; paidAt: Date | null; refundedAt: Date | null; createdAt: Date }[];
  returnRequest: { createdAt: Date; reason: string } | null;
  /** Audit rows for the order and its return requests. */
  audit: { id: string; actorUserId: string; action: string; data: Record<string, unknown>; createdAt: Date }[];
  actorNames: Record<string, string>;
}

const HOUSEHOLD = "Household";
const SYSTEM = "System";

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const STATUS_EVENT: Partial<Record<StoreOrderStatus, { title: string; tone: TimelineTone }>> = {
  placed: { title: "Order placed", tone: "neutral" },
  packed: { title: "Packed", tone: "neutral" },
  out_for_delivery: { title: "Sent out for delivery", tone: "neutral" },
  delivered: { title: "Delivered", tone: "good" },
  cancelled: { title: "Cancelled", tone: "bad" },
  returned: { title: "Marked returned", tone: "warn" },
};

export function buildOrderTimeline(input: OrderTimelineInput): OrderTimelineEvent[] {
  const { order: o, audit } = input;
  const actorOf = (id: string) => (id === "system" ? SYSTEM : (input.actorNames[id] ?? "Team member"));
  const events: OrderTimelineEvent[] = [];
  const used = new Set<string>();

  // The newest audit row for a status move names who made it.
  const statusAudit = (to: StoreOrderStatus) => {
    const hit = [...audit].reverse().find((a) => !used.has(a.id) && a.action === "order.status" && a.data.to === to);
    if (hit) used.add(hit.id);
    return hit ?? null;
  };

  if (o.paymentMode === "online" && o.totalPaise > 0) {
    events.push({ key: "started", at: o.createdAt, title: "Checkout started", detail: "Stock held while the household pays online.", actor: HOUSEHOLD, tone: "neutral" });
  }

  const refundLogged = audit.some((a) => a.action === "order.refund" || a.action === "return.refunded");
  for (const p of input.payments) {
    if (p.status === "paid" && p.paidAt) {
      events.push({ key: `pay-${p.id}`, at: p.paidAt, title: `Payment of ${formatINR(p.amountPaise)} received`, detail: "Paid online through Razorpay.", actor: HOUSEHOLD, tone: "good" });
    } else if (p.status === "failed") {
      events.push({ key: `payfail-${p.id}`, at: p.createdAt, title: "Online payment failed", detail: p.failureReason, actor: HOUSEHOLD, tone: "bad" });
    }
    if (p.refundId && p.refundedAt && !refundLogged) {
      events.push({ key: `refund-${p.id}`, at: p.refundedAt, title: `Refund of ${formatINR(p.amountPaise)} sent`, detail: `Razorpay refund ${p.refundId}`, actor: null, tone: "good" });
    }
  }

  const stamps: [StoreOrderStatus, Date | null][] = [
    ["placed", o.placedAt],
    ["packed", o.packedAt],
    ["out_for_delivery", o.shippedAt],
    ["delivered", o.deliveredAt],
    ["cancelled", o.cancelledAt],
    ["returned", o.returnedAt],
  ];
  for (const [status, at] of stamps) {
    if (!at) continue;
    // Receiving a return parcel is what marked the order returned: that row tells it better.
    if (status === "returned" && audit.some((a) => a.action === "return.received")) continue;
    const spec = STATUS_EVENT[status]!;
    const a = status === "placed" ? null : statusAudit(status);
    let actor: string | null = a ? actorOf(a.actorUserId) : null;
    let detail: string | null = null;
    if (status === "placed") {
      actor = HOUSEHOLD;
      detail = o.paymentMode === "cod" ? "Cash on delivery." : null;
    } else if (status === "cancelled") {
      detail = o.cancelReason;
      if (!actor) actor = o.cancelReason === "Cancelled by customer" ? HOUSEHOLD : o.cancelReason === "Payment not completed in time" ? SYSTEM : null;
    } else if (status === "delivered" && o.paymentMode === "cod" && o.totalPaise > 0) {
      detail = `${formatINR(o.totalPaise)} collected in cash.`;
    } else if (status === "returned") {
      detail = a?.data.restocked === true ? "Items put back in stock." : a ? "Stock not changed." : null;
    }
    events.push({ key: `status-${status}`, at, title: spec.title, detail, actor, tone: spec.tone });
  }

  if (input.returnRequest) {
    events.push({ key: "return-asked", at: input.returnRequest.createdAt, title: "Return requested", detail: input.returnRequest.reason, actor: HOUSEHOLD, tone: "warn" });
  }

  for (const a of audit) {
    if (used.has(a.id)) continue;
    const actor = actorOf(a.actorUserId);
    const base = { key: `audit-${a.id}`, at: a.createdAt, actor };
    const d = a.data;
    switch (a.action) {
      case "order.status": {
        // A move whose timestamp was since overwritten (none today), kept so nothing recorded is hidden.
        const to = str(d.to) as StoreOrderStatus | null;
        events.push({ ...base, title: `Status changed to ${to ? (STORE_STATUS_LABELS[to] ?? to) : "unknown"}`, detail: str(d.cancelReason), tone: "neutral" });
        break;
      }
      case "order.forward":
      case "order.auto_forward":
        events.push({
          ...base,
          title: `${d.previousPartnerId ? "Moved to" : "Forwarded to"} ${str(d.partnerName) ?? "a partner"}`,
          detail: a.action === "order.auto_forward" ? "Picked automatically by coverage." : null,
          tone: "neutral",
        });
        break;
      case "order.partner_cancel_notice":
        events.push({ ...base, title: `${str(d.partnerName) ?? "Partner"} told to stop this order`, detail: d.emailed === false ? "The email did not send. Call the partner." : "Cancellation email sent.", tone: d.emailed === false ? "bad" : "neutral" });
        break;
      case "order.details": {
        const bits = [str(d.courier) && `Courier: ${str(d.courier)}`, str(d.trackingNumber) && `Tracking: ${str(d.trackingNumber)}`].filter(Boolean);
        events.push({ ...base, title: "Courier, tracking or pinned note saved", detail: bits.join(" · ") || null, tone: "neutral" });
        break;
      }
      case "order.fulfilment": {
        const bits = [str(d.partnerRef) && `Reference: ${str(d.partnerRef)}`, str(d.partnerStatusNote)].filter(Boolean);
        events.push({ ...base, title: "Partner update saved", detail: bits.join(" · ") || null, tone: "neutral" });
        break;
      }
      case "order.note":
        events.push({ ...base, title: "Internal note", detail: str(d.note), tone: "neutral" });
        break;
      case "order.refund": {
        const amount = num(d.amountPaise);
        const refundId = str(d.refundId);
        events.push({
          ...base,
          title: `Refund${amount != null ? ` of ${formatINR(amount)}` : ""} ${refundId ? "sent through Razorpay" : "recorded as paid back by hand"}`,
          detail: [refundId && `Refund ${refundId}`, str(d.note)].filter(Boolean).join(" · ") || null,
          tone: "good",
        });
        break;
      }
      case "return.approved":
        events.push({ ...base, title: "Return approved", detail: str(d.note), tone: "neutral" });
        break;
      case "return.rejected":
        events.push({ ...base, title: "Return declined", detail: str(d.note), tone: "bad" });
        break;
      case "return.received":
        events.push({ ...base, title: "Returned parcel received", detail: [d.restocked === true ? "Items put back in stock." : "Stock not changed.", str(d.note)].filter(Boolean).join(" "), tone: "neutral" });
        break;
      case "return.refunded": {
        const amount = num(d.amountPaise);
        const refundId = str(d.refundId);
        events.push({
          ...base,
          title: amount ? `Refund of ${formatINR(amount)} ${refundId ? "sent through Razorpay" : "recorded as paid back by hand"}` : "Return closed, nothing to refund",
          detail: [refundId && `Refund ${refundId}`, str(d.note)].filter(Boolean).join(" · ") || null,
          tone: "good",
        });
        break;
      }
      default: {
        const words = a.action.replace(/[._-]+/g, " ").trim();
        events.push({ ...base, title: words.charAt(0).toUpperCase() + words.slice(1), detail: null, tone: "neutral" });
      }
    }
  }

  // Stable: events at the same instant keep the order they were built in.
  return events.map((e, i) => ({ e, i })).sort((a, b) => a.e.at.getTime() - b.e.at.getTime() || a.i - b.i).map(({ e }) => e);
}

/** More than one captured payment that was not refunded: the household paid twice. */
export function extraCapturedPaise(totalPaise: number, payments: { status: string; amountPaise: number; refundId: string | null }[]): number {
  const kept = payments.filter((p) => p.status === "paid" && !p.refundId).reduce((n, p) => n + p.amountPaise, 0);
  return Math.max(0, kept - totalPaise);
}
