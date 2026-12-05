/**
 * Pure rules for running the RUXs Store back office: how long an open order
 * has waited against the dispatch and delivery promises, a buyer's cash-on-
 * delivery record, and the order-list filters. No database, no I/O.
 */
import { todayIST } from "./time";
import type { StoreOrderStatus, StorePaymentMode } from "./store";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// ─── Waiting time (SLA) ──────────────────────────────────────────────

export type StoreWaitLevel = "ok" | "due" | "late";

export interface StoreOrderClock {
  status: StoreOrderStatus;
  createdAt: Date;
  placedAt: Date | null;
  packedAt: Date | null;
  shippedAt: Date | null;
  /** Promised delivery, in days after dispatch. */
  etaMaxDays: number | null;
}

export interface StoreOrderWait {
  /** When the clock for the current step started. */
  since: Date;
  /** The moment the promise for this step is broken. */
  dueBy: Date;
  hours: number;
  level: StoreWaitLevel;
  /** What the order is waiting for. */
  step: "pack" | "dispatch" | "deliver";
}

/** Used when an order has no delivery estimate of its own. */
export const STORE_DEFAULT_DELIVERY_DAYS = 7;

/**
 * How long an open order has waited, measured against what the household was
 * promised: dispatch within `dispatchDays` of placing the order, delivery
 * within the order's own estimate after dispatch. `due` = past half of the
 * allowance, `late` = past all of it. Null for orders nobody is waiting on.
 */
export function storeOrderWait(order: StoreOrderClock, dispatchDays: number, now: Date = new Date()): StoreOrderWait | null {
  let since: Date;
  let allowanceMs: number;
  let step: StoreOrderWait["step"];
  if (order.status === "placed" || order.status === "packed") {
    // Both steps share one promise: the parcel leaves within dispatchDays of the order.
    since = order.placedAt ?? order.createdAt;
    allowanceMs = Math.max(1, dispatchDays) * DAY_MS;
    step = order.status === "placed" ? "pack" : "dispatch";
  } else if (order.status === "out_for_delivery") {
    since = order.shippedAt ?? order.packedAt ?? order.placedAt ?? order.createdAt;
    allowanceMs = Math.max(1, order.etaMaxDays ?? STORE_DEFAULT_DELIVERY_DAYS) * DAY_MS;
    step = "deliver";
  } else {
    return null;
  }
  const waited = Math.max(0, now.getTime() - since.getTime());
  const level: StoreWaitLevel = waited > allowanceMs ? "late" : waited > allowanceMs / 2 ? "due" : "ok";
  return { since, dueBy: new Date(since.getTime() + allowanceMs), hours: Math.floor(waited / HOUR_MS), level, step };
}

/** "under 1 h", "5 h", "2 d", "2 d 6 h". */
export function waitLabel(hours: number): string {
  if (hours < 1) return "under 1 h";
  if (hours < 24) return `${hours} h`;
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  return h === 0 || d >= 7 ? `${d} d` : `${d} d ${h} h`;
}

// ─── Cash-on-delivery record ─────────────────────────────────────────

export interface CodRecord {
  /** COD orders that were delivered and paid for. */
  delivered: number;
  /** COD orders that left for delivery and came back without being delivered. */
  refused: number;
  /** COD orders cancelled before dispatch (by the household or by RUXs). */
  cancelled: number;
}

export type CodRisk = "none" | "watch" | "high";

/**
 * A flag from the buyer's own history, nothing guessed: `high` after two or
 * more refused COD parcels that make up at least half of their finished COD
 * orders; `watch` after any refusal, or three or more COD cancellations.
 */
export function codRisk(r: CodRecord): CodRisk {
  const finished = r.delivered + r.refused;
  if (r.refused >= 2 && r.refused * 2 >= finished) return "high";
  if (r.refused >= 1 || r.cancelled >= 3) return "watch";
  return "none";
}

/** One line that says what the flag is based on. */
export function codRiskReason(r: CodRecord): string {
  const parts: string[] = [];
  if (r.refused > 0) parts.push(`${r.refused} COD ${r.refused === 1 ? "parcel" : "parcels"} came back undelivered`);
  if (r.cancelled > 0) parts.push(`${r.cancelled} COD ${r.cancelled === 1 ? "order" : "orders"} cancelled before dispatch`);
  parts.push(`${r.delivered} COD ${r.delivered === 1 ? "order" : "orders"} delivered`);
  return parts.join(", ");
}

// ─── Order list filters ──────────────────────────────────────────────

export const STORE_ORDER_SORTS = ["newest", "oldest", "total_high", "total_low"] as const;
export type StoreOrderSort = (typeof STORE_ORDER_SORTS)[number];

export const STORE_ORDER_SORT_LABELS: Record<StoreOrderSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  total_high: "Highest total",
  total_low: "Lowest total",
};

const firstOf = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseOrderSort(v: string | string[] | undefined): StoreOrderSort {
  const s = firstOf(v);
  return (STORE_ORDER_SORTS as readonly string[]).includes(s ?? "") ? (s as StoreOrderSort) : "newest";
}

export function parsePaymentMode(v: string | string[] | undefined): StorePaymentMode | "all" {
  const s = firstOf(v);
  return s === "online" || s === "cod" ? s : "all";
}

/** A real calendar day as YYYY-MM-DD, else "". */
export function parseDay(v: string | string[] | undefined): string {
  const s = firstOf(v) ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const d = new Date(`${s}T00:00:00+05:30`);
  return Number.isNaN(d.getTime()) || todayIST(d) !== s ? "" : s;
}

/**
 * The instants an India-time day range covers: from 00:00 IST on `from` up to
 * (not including) 00:00 IST on the day after `to`. Swaps a reversed range.
 */
export function istDayRange(from: string, to: string): { start: Date | null; end: Date | null } {
  let a = from;
  let b = to;
  if (a && b && a > b) [a, b] = [b, a];
  return {
    start: a ? new Date(`${a}T00:00:00+05:30`) : null,
    end: b ? new Date(new Date(`${b}T00:00:00+05:30`).getTime() + DAY_MS) : null,
  };
}

// ─── Bulk status moves ───────────────────────────────────────────────

/** The steps an operator may apply to many orders at once. Cancel, return and refund stay one at a time. */
export const STORE_BULK_STATUSES = ["packed", "out_for_delivery", "delivered"] as const;
export type StoreBulkStatus = (typeof STORE_BULK_STATUSES)[number];

/** The status an order must be in right now for a bulk step to apply to it. */
export const STORE_BULK_FROM: Record<StoreBulkStatus, StoreOrderStatus> = {
  packed: "placed",
  out_for_delivery: "packed",
  delivered: "out_for_delivery",
};
