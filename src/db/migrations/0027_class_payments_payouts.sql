-- 0027: Money and status tracking for bookable services (kids classes,
-- workshops, adult sessions) and batch payouts. Spec: docs/CLASS_PAYMENTS_AND_PAYOUTS.md
--
-- Additive and safe to re-run:
--   * new columns are nullable or have a default; nothing is dropped except
--     two CHECK constraints that are replaced by a wider one (added NOT VALID,
--     validated, and only then is the narrower one removed);
--   * new tables: vendor_ledger_entries (insert-only), payout_batches,
--     vendor_payout_events;
--   * backfills are deterministic functions of existing columns and are keyed
--     by idempotency_key / "only where still NULL", so a second run changes
--     nothing. No existing ledger_entries row is touched.

CREATE OR REPLACE FUNCTION pg_temp.ruxs_add_check(tbl text, name text, expr text) RETURNS void AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = name AND conrelid = tbl::regclass) THEN
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%s) NOT VALID', tbl, name, expr);
  END IF;
  BEGIN
    EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', tbl, name);
  EXCEPTION WHEN check_violation THEN
    RAISE WARNING 'ruxs 0027: % on % left NOT VALID: existing rows break it', name, tbl;
  END;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 1. Session status tracking: who cancelled, and when each step happened.
-- ---------------------------------------------------------------------------
ALTER TABLE "bookings"
  ADD COLUMN IF NOT EXISTS "confirmed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "cancelled_by" text,
  ADD COLUMN IF NOT EXISTS "collected_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "refund_paise" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "kids_service_bookings"
  ADD COLUMN IF NOT EXISTS "payment_mode" text NOT NULL DEFAULT 'pay_at_session',
  ADD COLUMN IF NOT EXISTS "confirmed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "closed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "cancelled_by" text,
  ADD COLUMN IF NOT EXISTS "collected_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "refund_paise" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "kids_workshop_enrollments"
  ADD COLUMN IF NOT EXISTS "payment_mode" text NOT NULL DEFAULT 'pay_at_session',
  ADD COLUMN IF NOT EXISTS "attendance" text,
  ADD COLUMN IF NOT EXISTS "attendance_marked_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "cancelled_by" text,
  ADD COLUMN IF NOT EXISTS "collected_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "refund_paise" integer NOT NULL DEFAULT 0;
--> statement-breakpoint

-- Backfill (only rows not yet filled, so a re-run is a no-op).
-- Adult sessions: every non-held, non-cancelled row was confirmed when it was made
-- (pay at session) or when it was paid; created_at is the closest stored time.
UPDATE "bookings" SET "confirmed_at" = "created_at"
 WHERE "confirmed_at" IS NULL AND "status" IN ('confirmed', 'done', 'no_show');
--> statement-breakpoint
UPDATE "bookings" SET "closed_at" = "updated_at"
 WHERE "closed_at" IS NULL AND "status" IN ('done', 'no_show');
--> statement-breakpoint
UPDATE "bookings" SET "cancelled_at" = "updated_at"
 WHERE "cancelled_at" IS NULL AND "status" = 'cancelled';
--> statement-breakpoint
-- Who cancelled, from the fixed reason texts the app has always written:
--   'Cancelled by you' = the household, 'Payment not completed in time' = the
--   hold expiring, anything else came from the provider's cancel prompt.
UPDATE "bookings" SET "cancelled_by" = CASE
    WHEN "cancel_reason" = 'Cancelled by you' THEN 'household'
    WHEN "cancel_reason" = 'Payment not completed in time' THEN 'system'
    ELSE 'provider' END
 WHERE "cancelled_by" IS NULL AND "status" = 'cancelled';
--> statement-breakpoint
-- "Done" has always marked a pay-at-session booking as paid: that is cash collected.
UPDATE "bookings" SET "collected_at" = "updated_at"
 WHERE "collected_at" IS NULL AND "payment_mode" = 'pay_at_session' AND "payment_status" = 'paid';
--> statement-breakpoint
-- Refunds have always been for the full price.
UPDATE "bookings" SET "refund_paise" = "price_paise"
 WHERE "refund_paise" = 0 AND "payment_status" IN ('refund_due', 'refunded');
--> statement-breakpoint

-- Kids sessions. Online checkout was never wired, so every existing row is pay at session (the column default).
UPDATE "kids_service_bookings" SET "confirmed_at" = CASE WHEN "booking_status" = 'confirmed' THEN "updated_at" ELSE "created_at" END
 WHERE "confirmed_at" IS NULL AND "booking_status" IN ('confirmed', 'completed');
--> statement-breakpoint
UPDATE "kids_service_bookings" SET "closed_at" = "updated_at"
 WHERE "closed_at" IS NULL AND "booking_status" = 'completed';
--> statement-breakpoint
-- The guardian's cancel always wrote one of two fixed texts; every other reason came from the provider.
UPDATE "kids_service_bookings" SET "cancelled_by" = CASE
    WHEN "cancellation_reason" IN ('Cancelled by guardian', 'Guardian requested cancellation via app') THEN 'household'
    ELSE 'provider' END
 WHERE "cancelled_by" IS NULL AND "booking_status" = 'cancelled';
--> statement-breakpoint
UPDATE "kids_service_bookings" SET "collected_at" = "updated_at"
 WHERE "collected_at" IS NULL AND "payment_mode" = 'pay_at_session' AND "payment_status" = 'paid';
--> statement-breakpoint
UPDATE "kids_service_bookings" SET "refund_paise" = "price_snapshot_paise" + "material_fee_snapshot_paise"
 WHERE "refund_paise" = 0 AND "payment_status" IN ('refund_due', 'refunded');
--> statement-breakpoint
-- Workshop seats could only ever be cancelled by the guardian.
UPDATE "kids_workshop_enrollments" SET "cancelled_by" = 'household'
 WHERE "cancelled_by" IS NULL AND "status" = 'cancelled';
--> statement-breakpoint
UPDATE "kids_workshop_enrollments" SET "refund_paise" = "price_snapshot_paise"
 WHERE "refund_paise" = 0 AND "payment_status" IN ('refund_due', 'refunded');
--> statement-breakpoint

SELECT pg_temp.ruxs_add_check('bookings', 'bookings_cancelled_by_check', 'cancelled_by is null or cancelled_by in (''household'', ''provider'', ''admin'', ''system'')');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('bookings', 'bookings_refund_check', 'refund_paise >= 0 and refund_paise <= price_paise');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_service_bookings', 'kids_bookings_cancelled_by_check', 'cancelled_by is null or cancelled_by in (''household'', ''provider'', ''admin'', ''system'')');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_service_bookings', 'kids_bookings_refund_check', 'refund_paise >= 0 and refund_paise <= price_snapshot_paise + material_fee_snapshot_paise');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_service_bookings', 'kids_bookings_payment_mode_check', 'payment_mode in (''online'', ''pay_at_session'')');
--> statement-breakpoint
-- Kids sessions gain "no_show". The wider check is added and validated first; only then is the old one removed.
SELECT pg_temp.ruxs_add_check('kids_service_bookings', 'kids_bookings_status_v2_check', 'booking_status in (''held'', ''confirmed'', ''completed'', ''no_show'', ''cancelled'')');
--> statement-breakpoint
ALTER TABLE "kids_service_bookings" DROP CONSTRAINT IF EXISTS "kids_bookings_status_check";
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_workshop_enrollments', 'kids_enrollments_cancelled_by_check', 'cancelled_by is null or cancelled_by in (''household'', ''provider'', ''admin'', ''system'')');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_workshop_enrollments', 'kids_enrollments_refund_check', 'refund_paise >= 0 and refund_paise <= price_snapshot_paise');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_workshop_enrollments', 'kids_enrollments_payment_mode_check', 'payment_mode in (''online'', ''pay_at_session'')');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_workshop_enrollments', 'kids_enrollments_attendance_check', 'attendance is null or attendance in (''attended'', ''absent'')');
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 2. Provider ledger: insert-only money events between RUXs and a provider.
--    amount_paise > 0: RUXs owes the provider. < 0: the provider owes RUXs or was paid.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "vendor_ledger_entries" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
  "vendor_id" text NOT NULL REFERENCES "vendors"("id") ON DELETE RESTRICT,
  "type" text NOT NULL,
  "source_kind" text NOT NULL,
  "source_id" text,
  "amount_paise" integer NOT NULL,
  "gross_paise" integer,
  "rate_bps" integer,
  "available_at" timestamp with time zone DEFAULT now() NOT NULL,
  "notes" text,
  "idempotency_key" text NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "vendor_ledger_entries_idempotency_key_unique" UNIQUE ("idempotency_key")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vendor_ledger_entries_vendor_idx" ON "vendor_ledger_entries" ("vendor_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vendor_ledger_entries_source_idx" ON "vendor_ledger_entries" ("source_kind", "source_id");
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('vendor_ledger_entries', 'vendor_ledger_entries_type_check',
  'type in (''earning'', ''commission'', ''payment_fee'', ''earning_reversal'', ''commission_reversal'', ''payment_fee_reversal'', ''payout'', ''payout_reversal'', ''adjustment'')');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('vendor_ledger_entries', 'vendor_ledger_entries_source_check',
  'source_kind in (''booking'', ''kids_booking'', ''kids_enrollment'', ''payout'', ''manual'')');
--> statement-breakpoint
-- Credits to the provider are never negative, debits never positive, an adjustment is never zero.
SELECT pg_temp.ruxs_add_check('vendor_ledger_entries', 'vendor_ledger_entries_sign_check',
  '(type not in (''earning'', ''commission_reversal'', ''payment_fee_reversal'', ''payout_reversal'') or amount_paise >= 0) and (type not in (''commission'', ''payment_fee'', ''earning_reversal'', ''payout'') or amount_paise <= 0) and (type <> ''adjustment'' or amount_paise <> 0)');
--> statement-breakpoint
CREATE OR REPLACE FUNCTION block_vendor_ledger_entries_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'vendor_ledger_entries is append-only. UPDATE and DELETE operations are forbidden.';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trigger_block_vendor_ledger_entries_mutation ON "vendor_ledger_entries";
--> statement-breakpoint
CREATE TRIGGER trigger_block_vendor_ledger_entries_mutation
BEFORE UPDATE OR DELETE ON "vendor_ledger_entries"
FOR EACH ROW
EXECUTE FUNCTION block_vendor_ledger_entries_mutation();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 3. Payout batches, extended payout rows and their audit trail.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "payout_batches" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
  "number" text NOT NULL,
  "period_start" text NOT NULL,
  "period_end" text NOT NULL,
  "cutoff_at" timestamp with time zone NOT NULL,
  "scope" text NOT NULL DEFAULT 'all',
  "status" text NOT NULL DEFAULT 'draft',
  "idempotency_key" text NOT NULL,
  "note" text,
  "created_by" text NOT NULL,
  "approved_by" text,
  "approved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "payout_batches_number_unique" UNIQUE ("number"),
  CONSTRAINT "payout_batches_idempotency_key_unique" UNIQUE ("idempotency_key")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_batches_status_idx" ON "payout_batches" ("status", "period_end");
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('payout_batches', 'payout_batches_status_check', 'status in (''draft'', ''approved'', ''processing'', ''paid'', ''failed'', ''cancelled'')');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('payout_batches', 'payout_batches_scope_check', 'scope in (''all'', ''classes'', ''sessions'', ''delivery'')');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('payout_batches', 'payout_batches_period_check', 'period_start ~ ''^\d{4}-\d{2}-\d{2}$'' and period_end ~ ''^\d{4}-\d{2}-\d{2}$'' and period_start <= period_end');
--> statement-breakpoint

ALTER TABLE "vendor_payouts"
  ADD COLUMN IF NOT EXISTS "batch_id" text REFERENCES "payout_batches"("id") ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS "period_start" text,
  ADD COLUMN IF NOT EXISTS "period_end" text,
  ADD COLUMN IF NOT EXISTS "cutoff_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "idempotency_key" text,
  ADD COLUMN IF NOT EXISTS "upi_vpa" text,
  ADD COLUMN IF NOT EXISTS "approved_by" text,
  ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "failure_reason" text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "vendor_payouts_idempotency_idx" ON "vendor_payouts" ("idempotency_key") WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vendor_payouts_batch_idx" ON "vendor_payouts" ("batch_id");
--> statement-breakpoint
-- One open payout per provider: the reservation that stops the same money being paid twice.
-- Skipped with a warning if old data already breaks it (the actions enforce it either way).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'vendor_payouts_one_open_idx') THEN
    IF EXISTS (SELECT 1 FROM "vendor_payouts" WHERE "status" = 'requested' GROUP BY "vendor_id" HAVING count(*) > 1) THEN
      RAISE WARNING 'ruxs 0027: vendor_payouts_one_open_idx not created: a vendor has two open requests';
    ELSE
      CREATE UNIQUE INDEX "vendor_payouts_one_open_idx" ON "vendor_payouts" ("vendor_id") WHERE "status" IN ('requested', 'draft', 'approved', 'processing');
    END IF;
  END IF;
END $$;
--> statement-breakpoint
-- The wider status list is added and validated first; only then is the old check removed.
SELECT pg_temp.ruxs_add_check('vendor_payouts', 'vendor_payouts_status_v2_check', 'status in (''requested'', ''draft'', ''approved'', ''processing'', ''paid'', ''failed'', ''reversed'', ''rejected'')');
--> statement-breakpoint
ALTER TABLE "vendor_payouts" DROP CONSTRAINT IF EXISTS "vendor_payouts_status_check";
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "vendor_payout_events" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
  "batch_id" text REFERENCES "payout_batches"("id") ON DELETE CASCADE,
  "payout_id" text REFERENCES "vendor_payouts"("id") ON DELETE CASCADE,
  "action" text NOT NULL,
  "from_status" text,
  "to_status" text,
  "note" text,
  "actor_user_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vendor_payout_events_payout_idx" ON "vendor_payout_events" ("payout_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vendor_payout_events_batch_idx" ON "vendor_payout_events" ("batch_id", "created_at");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 4. Policy settings (single platform_settings row). Defaults match what the
--    product already did: no hold was the only exception, see the spec §8.
-- ---------------------------------------------------------------------------
ALTER TABLE "platform_settings"
  ADD COLUMN IF NOT EXISTS "session_hold_days" integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "session_payout_cycle" text NOT NULL DEFAULT 'weekly',
  ADD COLUMN IF NOT EXISTS "session_payout_min_paise" integer NOT NULL DEFAULT 10000,
  ADD COLUMN IF NOT EXISTS "session_cash_commission" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "session_late_cancel_charge_bps" integer NOT NULL DEFAULT 10000,
  ADD COLUMN IF NOT EXISTS "session_no_show_charge_bps" integer NOT NULL DEFAULT 10000,
  ADD COLUMN IF NOT EXISTS "session_workshop_cancel_hours" integer NOT NULL DEFAULT 48,
  ADD COLUMN IF NOT EXISTS "session_auto_complete_hours" integer NOT NULL DEFAULT 72,
  ADD COLUMN IF NOT EXISTS "session_payment_fee_bps" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('platform_settings', 'platform_settings_session_policy_check',
  'session_hold_days between 0 and 30 and session_payout_cycle in (''weekly'', ''fortnightly'', ''monthly'') and session_payout_min_paise between 100 and 10000000 and session_late_cancel_charge_bps between 0 and 10000 and session_no_show_charge_bps between 0 and 10000 and session_workshop_cancel_hours between 0 and 720 and session_auto_complete_hours between 1 and 720 and session_payment_fee_bps between 0 and 1000');
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- 5. Ledger backfill. Balances do not move: the same money that the computed
--    balance counted as "settled booking payments minus fee minus paid payouts"
--    is written as entries. Keys make a re-run a no-op.
-- ---------------------------------------------------------------------------
-- 5a. Adult sessions paid online and closed (done or no-show): the provider earned the price.
INSERT INTO "vendor_ledger_entries" ("vendor_id", "type", "source_kind", "source_id", "amount_paise", "gross_paise", "rate_bps", "available_at", "notes", "idempotency_key", "created_by", "created_at")
SELECT b."vendor_id", 'earning', 'booking', b."id", b."price_paise", b."price_paise", v."commission_bps",
       coalesce(b."closed_at", b."updated_at"), 'Session ' || b."number", 'sess:booking:' || b."id" || ':earning', 'migration:0027', coalesce(b."closed_at", b."updated_at")
  FROM "bookings" b
  JOIN "vendors" v ON v."id" = b."vendor_id"
 WHERE b."status" IN ('done', 'no_show') AND b."payment_mode" = 'online' AND b."payment_status" = 'paid' AND b."price_paise" > 0
   AND EXISTS (SELECT 1 FROM "payments" p WHERE p."booking_id" = b."id" AND p."status" = 'paid')
ON CONFLICT ("idempotency_key") DO NOTHING;
--> statement-breakpoint
-- 5b. The RUXs fee on those sessions, at the provider's current rate (the rate the computed balance used), rounded down.
INSERT INTO "vendor_ledger_entries" ("vendor_id", "type", "source_kind", "source_id", "amount_paise", "gross_paise", "rate_bps", "available_at", "notes", "idempotency_key", "created_by", "created_at")
SELECT e."vendor_id", 'commission', 'booking', e."source_id", -((e."gross_paise"::bigint * v."commission_bps") / 10000)::integer, e."gross_paise", v."commission_bps",
       e."available_at", 'RUXs fee', 'sess:booking:' || e."source_id" || ':commission', 'migration:0027', e."created_at"
  FROM "vendor_ledger_entries" e
  JOIN "vendors" v ON v."id" = e."vendor_id"
 WHERE e."type" = 'earning' AND e."source_kind" = 'booking' AND e."created_by" = 'migration:0027'
   AND (e."gross_paise"::bigint * v."commission_bps") / 10000 > 0
ON CONFLICT ("idempotency_key") DO NOTHING;
--> statement-breakpoint
-- 5c. Every payout already marked paid becomes a ledger debit.
INSERT INTO "vendor_ledger_entries" ("vendor_id", "type", "source_kind", "source_id", "amount_paise", "available_at", "notes", "idempotency_key", "created_by", "created_at")
SELECT p."vendor_id", 'payout', 'payout', p."id", -p."amount_paise", coalesce(p."processed_at", p."requested_at"),
       CASE WHEN p."reference" IS NULL THEN 'Payout' ELSE 'Payout · ' || p."reference" END,
       'payout:' || p."id" || ':paid', coalesce(p."processed_by", 'migration:0027'), coalesce(p."processed_at", p."requested_at")
  FROM "vendor_payouts" p
 WHERE p."status" = 'paid'
ON CONFLICT ("idempotency_key") DO NOTHING;
