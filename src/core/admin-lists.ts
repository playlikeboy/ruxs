/**
 * Pure helpers for the admin console's lists: URL filter parsing, paging and
 * the "needs action" rules. No db, next or react imports.
 */
import { addDaysIST } from "./time";

/** A page number from the URL: a positive integer, else 1. */
export function parsePage(raw: string | undefined): number {
  if (!raw || !/^\d{1,6}$/.test(raw)) return 1;
  return Math.max(1, Number(raw));
}

/** Total pages for a count; an empty list still has one page. */
export function pageCount(total: number, limit: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, limit)));
}

/** A YYYY-MM-DD date from the URL, else undefined. Rejects impossible dates such as 2026-02-31. */
export function parseDay(raw: string | undefined): string | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const d = new Date(raw + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return undefined;
  return raw;
}

/** One value out of an allowed list, else "". */
export function pick<T extends string>(raw: string | undefined, allowed: readonly T[]): T | "" {
  return (allowed as readonly string[]).includes(raw ?? "") ? (raw as T) : "";
}

/**
 * The instants that bound an inclusive range of IST calendar days.
 * `from` alone is open-ended forwards, `to` alone open-ended backwards.
 */
export function istDayRange(from?: string, to?: string): { start?: Date; end?: Date } {
  return {
    start: from ? new Date(from + "T00:00:00+05:30") : undefined,
    end: to ? new Date(addDaysIST(to, 1) + "T00:00:00+05:30") : undefined,
  };
}

/** A URL for a list page, keeping only the filters that are set. `page` 1 is left out. */
export function listHref(path: string, filters: Record<string, string | number | undefined | null>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === "") continue;
    if (k === "page" && Number(v) <= 1) continue;
    params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Minutes a new order may wait for the store before an admin should look at it. */
export const STUCK_PLACED_MINUTES = 30;

/**
 * An open order nobody is moving: the store has not accepted it within
 * STUCK_PLACED_MINUTES, or its delivery day has already passed.
 */
export function isStuckOrder(order: { status: string; createdAt: Date; deliverOn: string }, now: Date, today: string): boolean {
  if (order.status === "placed" && now.getTime() - order.createdAt.getTime() > STUCK_PLACED_MINUTES * 60_000) return true;
  if (["placed", "accepted", "out_for_delivery"].includes(order.status) && order.deliverOn < today) return true;
  return false;
}

/** One line for a ticket's internal history: who, when (IST) and what changed. */
export function ticketHistoryLine(input: { at: Date; by: string; changes: string[]; note?: string }): string {
  const when = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(input.at);
  const parts = [...input.changes];
  if (input.note) parts.push(input.note.replace(/\s*\n+\s*/g, " "));
  return `[${when} · ${input.by}] ${parts.join("; ")}`;
}

export interface TimelineEvent {
  at: Date;
  title: string;
  detail?: string;
  tone: "neutral" | "good" | "bad" | "warn";
}

/**
 * An app order's history from what the database records: its own timestamps,
 * online payment attempts and admin actions. Oldest first.
 */
export function orderTimeline(input: {
  order: {
    status: string;
    createdAt: Date;
    updatedAt: Date;
    acceptedAt: Date | null;
    vendorDeliveredAt: Date | null;
    consumerDeliveredAt: Date | null;
    deliveredAt: Date | null;
    cancelReason: string | null;
    paymentMode: string;
  };
  payments?: { status: string; createdAt: Date; paidAt: Date | null; failureReason: string | null }[];
  adminActions?: { at: Date; actor: string; action: string; reason?: string }[];
}): TimelineEvent[] {
  const { order } = input;
  const events: TimelineEvent[] = [
    { at: order.createdAt, title: order.paymentMode === "online" ? "Checkout started" : "Order placed", tone: "neutral" },
  ];
  for (const p of input.payments ?? []) {
    if (p.status === "paid" && p.paidAt) events.push({ at: p.paidAt, title: "Paid online", tone: "good" });
    else if (p.status === "failed") events.push({ at: p.createdAt, title: "Online payment failed", detail: p.failureReason ?? undefined, tone: "bad" });
  }
  if (order.acceptedAt) events.push({ at: order.acceptedAt, title: "Store accepted", tone: "neutral" });
  if (order.vendorDeliveredAt) events.push({ at: order.vendorDeliveredAt, title: "Store marked delivered", tone: "neutral" });
  if (order.consumerDeliveredAt) events.push({ at: order.consumerDeliveredAt, title: "Household confirmed delivery", tone: "neutral" });
  if (order.deliveredAt) events.push({ at: order.deliveredAt, title: "Delivered", detail: "Charge written to the ledger", tone: "good" });
  if (order.status === "cancelled" || order.status === "rejected") {
    events.push({ at: order.updatedAt, title: order.status === "rejected" ? "Store declined" : "Cancelled", detail: order.cancelReason ?? undefined, tone: "bad" });
  }
  for (const a of input.adminActions ?? []) {
    events.push({ at: a.at, title: `Admin action: ${a.action}`, detail: [a.actor, a.reason].filter(Boolean).join(" · "), tone: "warn" });
  }
  // Stable: equal instants keep the order above (delivered after the confirmation that caused it).
  return events.map((e, i) => ({ e, i })).sort((x, y) => x.e.at.getTime() - y.e.at.getTime() || x.i - y.i).map((x) => x.e);
}
