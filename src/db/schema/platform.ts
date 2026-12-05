import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  doublePrecision,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { vendors } from "./vendors";
import { customers } from "./customers";
import { shopOrders } from "./shop";

/** Service categories shown to households (tiffin, water, …). Managed in /admin. */
export const categories = pgTable("categories", {
  id: text("id").primaryKey(), // slug, also products.kind
  label: text("label").notNull(),
  shortLabel: text("short_label").notNull(),
  emoji: text("emoji").notNull(),
  blurb: text("blurb").notNull().default(""),
  tint: text("tint").notNull().default("#F4F4F5"), // hex
  coverFrom: text("cover_from").notNull().default("#F4F4F5"),
  coverTo: text("cover_to").notNull().default("#FFFFFF"),
  sort: integer("sort").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  fulfilment: text("fulfilment").notNull().default("delivery"), // delivery (tiffin, water) or booking (trainers, physio)
  vendorType: text("vendor_type").notNull().default("store"), // which per-type tables its vendors use, see core/vendor-types
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Named neighbourhood centres, used to label GPS points and place vendors without a pin. */
export const localities = pgTable("localities", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** People with full /admin access, by verified email or Hexclave user id. */
export const platformAdmins = pgTable("platform_admins", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  email: text("email").unique(),
  userId: text("user_id").unique(),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Online payments collected by RUXs through Razorpay, on behalf of a vendor. */
export const payments = pgTable(
  "payments",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade" }),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    purpose: text("purpose").notNull(), // shop_order, dues, booking
    shopOrderId: text("shop_order_id").references(() => shopOrders.id, { onDelete: "set null" }),
    bookingId: text("booking_id"), // FK to bookings (declared in SQL; kept loose here to avoid a schema import cycle)
    amountPaise: integer("amount_paise").notNull(),
    razorpayOrderId: text("razorpay_order_id").notNull().unique(),
    razorpayPaymentId: text("razorpay_payment_id").unique(),
    status: text("status").notNull().default("created"), // created, paid, failed
    failureReason: text("failure_reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("payments_vendor_status_idx").on(t.vendorId, t.status),
    index("payments_shop_order_idx").on(t.shopOrderId),
    check("payments_purpose_check", sql`${t.purpose} in ('shop_order', 'dues', 'booking')`),
    check("payments_status_check", sql`${t.status} in ('created', 'paid', 'failed')`),
    check("payments_amount_check", sql`${t.amountPaise} > 0`),
  ]
);

/** Money RUXs owes a vendor, withdrawn monthly. Admin marks each request paid after a manual transfer. */
export const vendorPayouts = pgTable(
  "vendor_payouts",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade" }),
    amountPaise: integer("amount_paise").notNull(),
    status: text("status").notNull().default("requested"), // requested, draft, approved, processing, paid, failed, reversed, rejected
    period: text("period"), // YYYY-MM
    requestedBy: text("requested_by").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
    processedBy: text("processed_by"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    reference: text("reference"), // UTR / transfer id
    note: text("note"),
    // Batch payouts (0027, docs/CLASS_PAYMENTS_AND_PAYOUTS.md §7)
    batchId: text("batch_id").references(() => payoutBatches.id, { onDelete: "restrict" }),
    periodStart: text("period_start"), // YYYY-MM-DD, IST
    periodEnd: text("period_end"), // YYYY-MM-DD, IST
    cutoffAt: timestamp("cutoff_at", { withTimezone: true }), // ledger entries available before this were counted
    idempotencyKey: text("idempotency_key"), // batch:{batchId}:{vendorId}
    upiVpa: text("upi_vpa"), // where the money was sent, snapshotted
    approvedBy: text("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
  },
  (t) => [
    index("vendor_payouts_vendor_idx").on(t.vendorId, t.status),
    index("vendor_payouts_batch_idx").on(t.batchId),
    uniqueIndex("vendor_payouts_idempotency_idx").on(t.idempotencyKey).where(sql`${t.idempotencyKey} is not null`),
    // One open payout per provider: the reservation that stops the same money being paid twice.
    uniqueIndex("vendor_payouts_one_open_idx").on(t.vendorId).where(sql`${t.status} in ('requested', 'draft', 'approved', 'processing')`),
    check("vendor_payouts_status_v2_check", sql`${t.status} in ('requested', 'draft', 'approved', 'processing', 'paid', 'failed', 'reversed', 'rejected')`),
    check("vendor_payouts_amount_check", sql`${t.amountPaise} > 0`),
  ]
);

/** One settlement run: the payouts created together for an IST period. */
export const payoutBatches = pgTable(
  "payout_batches",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    number: text("number").notNull().unique(), // PB-20261130-A1B2
    periodStart: text("period_start").notNull(), // YYYY-MM-DD, IST
    periodEnd: text("period_end").notNull(),
    cutoffAt: timestamp("cutoff_at", { withTimezone: true }).notNull(), // period_end + 1 day, 00:00 IST
    scope: text("scope").notNull().default("all"), // all, classes, sessions, delivery
    status: text("status").notNull().default("draft"), // draft, approved, processing, paid, failed, cancelled
    idempotencyKey: text("idempotency_key").notNull().unique(), // batch:{start}:{end}:{scope}
    note: text("note"),
    createdBy: text("created_by").notNull(),
    approvedBy: text("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("payout_batches_status_idx").on(t.status, t.periodEnd),
    check("payout_batches_status_check", sql`${t.status} in ('draft', 'approved', 'processing', 'paid', 'failed', 'cancelled')`),
    check("payout_batches_scope_check", sql`${t.scope} in ('all', 'classes', 'sessions', 'delivery')`),
  ]
);

/** Audit trail: every state change of a payout or batch, with who and why. */
export const vendorPayoutEvents = pgTable(
  "vendor_payout_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    batchId: text("batch_id").references(() => payoutBatches.id, { onDelete: "cascade" }),
    payoutId: text("payout_id"), // FK to vendor_payouts in SQL
    action: text("action").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    note: text("note"),
    actorUserId: text("actor_user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("vendor_payout_events_payout_idx").on(t.payoutId, t.createdAt), index("vendor_payout_events_batch_idx").on(t.batchId, t.createdAt)]
);

/**
 * Insert-only money events between RUXs and a provider (sessions, adjustments, payouts).
 * amountPaise > 0: RUXs owes the provider. < 0: the provider owes RUXs or was paid.
 * A database trigger blocks UPDATE and DELETE (0027). Fix mistakes with a reversing entry.
 */
export const vendorLedgerEntries = pgTable(
  "vendor_ledger_entries",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => vendors.id, { onDelete: "restrict" }),
    type: text("type").notNull(), // earning, commission, payment_fee, *_reversal, payout, payout_reversal, adjustment
    sourceKind: text("source_kind").notNull(), // booking, kids_booking, kids_enrollment, payout, manual
    sourceId: text("source_id"),
    amountPaise: integer("amount_paise").notNull(),
    grossPaise: integer("gross_paise"), // what the entry was computed from
    rateBps: integer("rate_bps"), // commission or fee rate used
    availableAt: timestamp("available_at", { withTimezone: true }).defaultNow().notNull(), // counts toward a payout from here (hold)
    notes: text("notes"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("vendor_ledger_entries_vendor_idx").on(t.vendorId, t.createdAt),
    index("vendor_ledger_entries_source_idx").on(t.sourceKind, t.sourceId),
    check(
      "vendor_ledger_entries_type_check",
      sql`${t.type} in ('earning', 'commission', 'payment_fee', 'earning_reversal', 'commission_reversal', 'payment_fee_reversal', 'payout', 'payout_reversal', 'adjustment')`
    ),
    check("vendor_ledger_entries_source_check", sql`${t.sourceKind} in ('booking', 'kids_booking', 'kids_enrollment', 'payout', 'manual')`),
    check(
      "vendor_ledger_entries_sign_check",
      sql`(${t.type} not in ('earning', 'commission_reversal', 'payment_fee_reversal', 'payout_reversal') or ${t.amountPaise} >= 0) and (${t.type} not in ('commission', 'payment_fee', 'earning_reversal', 'payout') or ${t.amountPaise} <= 0) and (${t.type} <> 'adjustment' or ${t.amountPaise} <> 0)`
    ),
  ]
);

/** One review per signed-in household per store. */
export const vendorReviews = pgTable(
  "vendor_reviews",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    vendorId: text("vendor_id")
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade" }),
    customerId: text("customer_id").references(() => customers.id, { onDelete: "cascade" }), // set when they are also a customer
    userId: text("user_id").notNull(),
    authorName: text("author_name").notNull(), // shown as "Priya S."
    rating: integer("rating").notNull(), // 1..5
    comment: text("comment"),
    reply: text("reply"), // the store's public reply
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    isHidden: boolean("is_hidden").notNull().default(false), // hidden by admin
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("vendor_reviews_vendor_user_idx").on(t.vendorId, t.userId),
    index("vendor_reviews_vendor_visible_idx").on(t.vendorId, t.isHidden),
    check("vendor_reviews_rating_check", sql`${t.rating} between 1 and 5`),
  ]
);

/** Single-row platform knobs, edited at /admin/settings. */
export const platformSettings = pgTable("platform_settings", {
  id: integer("id").primaryKey().default(1),
  discoveryRadiusKm: integer("discovery_radius_km").notNull().default(10), // default household search radius; each household can pick its own
  // Class and session money policy (0027, docs/CLASS_PAYMENTS_AND_PAYOUTS.md §8)
  sessionHoldDays: integer("session_hold_days").notNull().default(3),
  sessionPayoutCycle: text("session_payout_cycle").notNull().default("weekly"), // weekly, fortnightly, monthly
  sessionPayoutMinPaise: integer("session_payout_min_paise").notNull().default(10000),
  sessionCashCommission: boolean("session_cash_commission").notNull().default(false),
  sessionLateCancelChargeBps: integer("session_late_cancel_charge_bps").notNull().default(10000),
  sessionNoShowChargeBps: integer("session_no_show_charge_bps").notNull().default(10000),
  sessionWorkshopCancelHours: integer("session_workshop_cancel_hours").notNull().default(48),
  sessionAutoCompleteHours: integer("session_auto_complete_hours").notNull().default(72),
  sessionPaymentFeeBps: integer("session_payment_fee_bps").notNull().default(0),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Notification preferences for users (orders, plans, bills, reviews, pwa push). */
export const notificationPreferences = pgTable("notification_preferences", {
  userId: text("user_id").primaryKey(),
  emailOrders: boolean("email_orders").notNull().default(true),
  emailPlans: boolean("email_plans").notNull().default(true),
  emailBills: boolean("email_bills").notNull().default(true),
  emailReviews: boolean("email_reviews").notNull().default(true),
  pwaPush: boolean("pwa_push").notNull().default(true),
  pushSubscription: text("push_subscription"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Hero slides on the household home screen: offers, announcements, features. Managed in /admin/banners. */
export const homeBanners = pgTable(
  "home_banners",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    imageUrl: text("image_url"),
    href: text("href").notNull().default("/app"),
    ctaLabel: text("cta_label"),
    tone: text("tone").notNull().default("peach"), // peach, mint, butter, blush
    sort: integer("sort").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("home_banners_sort_idx").on(t.sort),
    check("home_banners_tone_check", sql`${t.tone} in ('peach', 'mint', 'butter', 'blush')`),
  ]
);
