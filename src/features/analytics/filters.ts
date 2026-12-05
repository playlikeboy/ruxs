import { z } from "zod";
import {
  GRANULARITIES,
  RANGE_PRESETS,
  isIsoDate,
  previousPeriod,
  resolveGranularity,
  resolvePeriod,
  type Granularity,
  type Period,
  type RangePreset,
} from "@/core/analytics";

/**
 * Analytics filters live in the URL, so a view can be shared or bookmarked.
 * Everything is validated here: an unknown or malformed value is dropped and
 * the default is used instead, never passed on to a query.
 */

export type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** A short free-text key (slug, id, city). Empty means "not set". */
const key = z
  .string()
  .trim()
  .max(120)
  .transform((v) => (v === "" ? undefined : v))
  .optional()
  .catch(undefined);

const oneOf = <T extends string>(values: readonly T[]) =>
  z
    .enum(values as [T, ...T[]])
    .optional()
    .catch(undefined);

const isoDate = z
  .string()
  .refine(isIsoDate)
  .optional()
  .catch(undefined);

const commonShape = {
  range: oneOf(RANGE_PRESETS),
  from: isoDate,
  to: isoDate,
  g: oneOf(GRANULARITIES),
  cmp: oneOf(["0", "1"] as const),
};

export interface CommonFilters {
  range: RangePreset;
  period: Period;
  previous: Period | null;
  compare: boolean;
  granularity: Granularity;
  /** The grain the URL asked for, if any (the resolved one may be coarser). */
  askedGranularity?: Granularity;
}

export const DEFAULT_RANGE: RangePreset = "30d";

function resolveCommon(raw: { range?: RangePreset; from?: string; to?: string; g?: Granularity; cmp?: "0" | "1" }, today: string): CommonFilters {
  // Two valid dates always mean a custom range: the date form has no preset picker to keep in sync.
  const range: RangePreset = raw.from && raw.to ? "custom" : raw.range && raw.range !== "custom" ? raw.range : DEFAULT_RANGE;
  const period = resolvePeriod({ range, from: raw.from, to: raw.to, today });
  const compare = raw.cmp !== "0";
  return {
    range,
    period,
    previous: compare ? previousPeriod(period) : null,
    compare,
    granularity: resolveGranularity(period, raw.g),
    askedGranularity: raw.g,
  };
}

// ── Admin ────────────────────────────────────────────────────────────────────

export const ADMIN_SOURCES = ["plan", "order", "booking", "kids", "workshop", "store"] as const;
export type AdminSource = (typeof ADMIN_SOURCES)[number];
export const ADMIN_SOURCE_LABELS: Record<AdminSource, string> = {
  plan: "Plan deliveries",
  order: "One-time orders",
  booking: "Service bookings",
  kids: "Kids bookings",
  workshop: "Workshop enrolments",
  store: "RUXs Store orders",
};

/** Vendor types as analytics groups them: every kids type is one group, and RUXs Store stands beside the vendors. */
export const TYPE_GROUPS = ["tiffin", "water", "milk", "gifts", "store", "fitness", "physio", "mehndi", "kids", "ruxs_store"] as const;
export type TypeGroup = (typeof TYPE_GROUPS)[number];
export const TYPE_GROUP_LABELS: Record<TypeGroup, string> = {
  tiffin: "Tiffin",
  water: "Water",
  milk: "Dairy",
  gifts: "Gifts",
  store: "Local stores",
  fitness: "Fitness",
  physio: "Physio",
  mehndi: "Mehndi",
  kids: "Kids",
  ruxs_store: "RUXs Store",
};

export const PAY_METHODS = ["online", "cod", "monthly_bill", "pay_at_session", "kids_pass", "kids_booking"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const PAY_METHOD_LABELS: Record<PayMethod, string> = {
  online: "Online",
  cod: "Cash on delivery",
  monthly_bill: "Monthly bill",
  pay_at_session: "Pay at session",
  kids_pass: "Kids pass",
  kids_booking: "Kids booking",
};

/** Each surface's raw statuses fold into three groups, so a filter means the same thing everywhere. */
export const STATUS_GROUPS = ["completed", "open", "cancelled"] as const;
export type StatusGroup = (typeof STATUS_GROUPS)[number];
export const STATUS_GROUP_LABELS: Record<StatusGroup, string> = {
  completed: "Completed",
  open: "In progress",
  cancelled: "Cancelled or skipped",
};

export const HOUSEHOLD_KINDS = ["new", "returning"] as const;

export const ADMIN_SPLITS = ["type", "source", "pay", "category", "status"] as const;
export type AdminSplit = (typeof ADMIN_SPLITS)[number];
export const ADMIN_SPLIT_LABELS: Record<AdminSplit, string> = {
  type: "Vendor type",
  source: "Order type",
  pay: "Payment method",
  category: "Category",
  status: "Status",
};

const adminSchema = z.object({
  ...commonShape,
  split: oneOf(ADMIN_SPLITS),
  type: oneOf(TYPE_GROUPS),
  vendor: key,
  category: key,
  city: key,
  area: key,
  pay: oneOf(PAY_METHODS),
  status: oneOf(STATUS_GROUPS),
  source: oneOf(ADMIN_SOURCES),
  hh: oneOf(HOUSEHOLD_KINDS),
});

export interface AdminFilters extends CommonFilters {
  split: AdminSplit;
  type?: TypeGroup;
  vendor?: string;
  category?: string;
  city?: string;
  area?: string;
  pay?: PayMethod;
  status?: StatusGroup;
  source?: AdminSource;
  hh?: "new" | "returning";
}

function pick(sp: SearchParams, keys: readonly string[]): Record<string, string | undefined> {
  return Object.fromEntries(keys.map((k) => [k, first(sp[k])]));
}

export function parseAdminFilters(sp: SearchParams, today: string): AdminFilters {
  const raw = adminSchema.parse(pick(sp, Object.keys(adminSchema.shape)));
  const { range: _r, from: _f, to: _t, g: _g, cmp: _c, split, ...dims } = raw;
  return { ...resolveCommon(raw, today), split: split ?? "type", ...dims };
}

// ── Seller portal (RUXs Store) ───────────────────────────────────────────────

export const STORE_STATUS_FILTERS = ["awaiting_payment", "placed", "packed", "out_for_delivery", "delivered", "cancelled", "returned"] as const;
export const STORE_PAY_FILTERS = ["online", "cod"] as const;
export const AGE_BANDS = ["0-2", "3-5", "6-8", "9-12", "13+"] as const;
export type AgeBand = (typeof AGE_BANDS)[number];
export const AGE_BAND_RANGE: Record<AgeBand, [number, number]> = {
  "0-2": [0, 2],
  "3-5": [3, 5],
  "6-8": [6, 8],
  "9-12": [9, 12],
  "13+": [13, 99],
};
export const AGE_BAND_LABELS: Record<AgeBand, string> = {
  "0-2": "0 to 2 years",
  "3-5": "3 to 5 years",
  "6-8": "6 to 8 years",
  "9-12": "9 to 12 years",
  "13+": "13 years and up",
};

export const SELLER_SPLITS = ["pay", "status", "zone", "coupon"] as const;
export type SellerSplit = (typeof SELLER_SPLITS)[number];
export const SELLER_SPLIT_LABELS: Record<SellerSplit, string> = {
  pay: "Payment method",
  status: "Order status",
  zone: "Shipping zone",
  coupon: "Coupon use",
};

const sellerSchema = z.object({
  ...commonShape,
  split: oneOf(SELLER_SPLITS),
  cat: key,
  product: key,
  collection: key,
  age: oneOf(AGE_BANDS),
  pay: oneOf(STORE_PAY_FILTERS),
  status: oneOf(STORE_STATUS_FILTERS),
  state: key,
  zone: key,
  coupon: oneOf(["yes", "no"] as const),
});

export interface SellerFilters extends CommonFilters {
  split: SellerSplit;
  cat?: string;
  product?: string;
  collection?: string;
  age?: AgeBand;
  pay?: (typeof STORE_PAY_FILTERS)[number];
  status?: (typeof STORE_STATUS_FILTERS)[number];
  state?: string;
  zone?: string;
  coupon?: "yes" | "no";
}

export function parseSellerFilters(sp: SearchParams, today: string): SellerFilters {
  const raw = sellerSchema.parse(pick(sp, Object.keys(sellerSchema.shape)));
  const { range: _r, from: _f, to: _t, g: _g, cmp: _c, split, ...dims } = raw;
  return { ...resolveCommon(raw, today), split: split ?? "pay", ...dims };
}

/** True when a filter narrows by product, so sales are item sales, not whole-order totals. */
export function sellerItemFilterActive(f: SellerFilters): boolean {
  return Boolean(f.cat || f.product || f.collection || f.age);
}

// ── Merchant panel ───────────────────────────────────────────────────────────

export const MERCHANT_KINDS = ["plan", "order", "booking", "workshop"] as const;
export type MerchantKind = (typeof MERCHANT_KINDS)[number];
export const MERCHANT_KIND_LABELS: Record<MerchantKind, string> = {
  plan: "Plan deliveries",
  order: "One-time orders",
  booking: "Bookings",
  workshop: "Workshop enrolments",
};

export const MERCHANT_SPLITS = ["kind", "pay", "status"] as const;
export type MerchantSplit = (typeof MERCHANT_SPLITS)[number];
export const MERCHANT_SPLIT_LABELS: Record<MerchantSplit, string> = {
  kind: "Order type",
  pay: "Payment method",
  status: "Status",
};

export const WEEKDAY_KEYS = ["1", "2", "3", "4", "5", "6", "7"] as const;

const merchantSchema = z.object({
  ...commonShape,
  split: oneOf(MERCHANT_SPLITS),
  item: key,
  kind: oneOf(MERCHANT_KINDS),
  pay: oneOf(PAY_METHODS),
  status: oneOf(STATUS_GROUPS),
  dow: oneOf(WEEKDAY_KEYS),
});

export interface MerchantFilters extends CommonFilters {
  split: MerchantSplit;
  item?: string;
  kind?: MerchantKind;
  pay?: PayMethod;
  status?: StatusGroup;
  dow?: (typeof WEEKDAY_KEYS)[number];
}

export function parseMerchantFilters(sp: SearchParams, today: string): MerchantFilters {
  const raw = merchantSchema.parse(pick(sp, Object.keys(merchantSchema.shape)));
  const { range: _r, from: _f, to: _t, g: _g, cmp: _c, split, ...dims } = raw;
  return { ...resolveCommon(raw, today), split: split ?? "kind", ...dims };
}

// ── URLs ─────────────────────────────────────────────────────────────────────

/**
 * The query string for the current view with some params changed. Undefined
 * or empty removes a param; picking a preset drops a custom from/to pair.
 */
export function withParams(current: SearchParams, changes: Record<string, string | undefined>, keep: readonly string[]): string {
  const out = new URLSearchParams();
  const merged: Record<string, string | undefined> = { ...pick(current, keep), ...changes };
  if (changes.range && changes.range !== "custom") {
    merged.from = undefined;
    merged.to = undefined;
  }
  for (const k of keep) {
    const v = merged[k];
    if (v !== undefined && v !== "") out.set(k, v);
  }
  const qs = out.toString();
  return qs ? `?${qs}` : "";
}

export const ADMIN_PARAM_KEYS = Object.keys(adminSchema.shape);
export const SELLER_PARAM_KEYS = Object.keys(sellerSchema.shape);
export const MERCHANT_PARAM_KEYS = Object.keys(merchantSchema.shape);
