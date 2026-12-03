-- 0026: Money and count integrity. Additive only and safe to re-run.
--   * CHECK constraints so no writer (action, script, seed or admin SQL) can
--     store a negative price, deposit, quantity or a ledger amount whose sign
--     contradicts its type. Each is added NOT VALID (new rows are checked at
--     once, existing rows are not scanned under the ADD lock), then validated.
--     If old production data breaks a rule, validation is skipped with a
--     WARNING and the constraint stays NOT VALID (still enforced for new and
--     updated rows) so the migration never fails on existing data. Find those
--     rows with the constraint's expression and fix them by hand (the ledger:
--     with a reversing entry, never an UPDATE), then VALIDATE CONSTRAINT.
--   * Indexes for hot reads: ledger by customer (khata, dues, household app)
--     and orders by product and date (cron tick lock check).
-- Nothing is dropped and no row is changed.

CREATE OR REPLACE FUNCTION pg_temp.ruxs_add_check(tbl text, name text, expr text) RETURNS void AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = name AND conrelid = tbl::regclass) THEN
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%s) NOT VALID', tbl, name, expr);
  END IF;
  BEGIN
    EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', tbl, name);
  EXCEPTION WHEN check_violation THEN
    RAISE WARNING 'ruxs 0026: % on % left NOT VALID: existing rows break it', name, tbl;
  END;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('products', 'products_money_check', 'price_paise >= 0 and deposit_paise >= 0');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('subscriptions', 'subscriptions_qty_check', 'qty >= 1');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('day_changes', 'day_changes_qty_check', 'qty >= 0');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('orders', 'orders_money_check', 'qty >= 0 and unit_price_paise >= 0');
--> statement-breakpoint
-- Charges are never negative and credits never positive; adjustments go either way.
SELECT pg_temp.ruxs_add_check(
  'ledger_entries',
  'ledger_entries_sign_check',
  '(type not in (''delivery'', ''late_fee'', ''deposit'') or amount_paise >= 0) and (type not in (''payment'', ''deposit_refund'') or amount_paise <= 0)'
);
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check(
  'shop_orders',
  'shop_orders_money_check',
  'subtotal_paise >= 0 and discount_paise >= 0 and discount_paise <= subtotal_paise and gst_paise >= 0 and delivery_fee_paise >= 0 and total_paise >= 0'
);
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('shop_order_items', 'shop_order_items_money_check', 'unit_price_paise >= 0 and line_total_paise = unit_price_paise * qty');
--> statement-breakpoint
-- priceBreakup() and the payout maths (commission at most 50%) throw outside
-- these ranges, which would break every checkout or payout at that store.
SELECT pg_temp.ruxs_add_check(
  'vendors',
  'vendors_pricing_check',
  'delivery_fee_paise >= 0 and min_order_paise >= 0 and gst_bps between 0 and 2800 and discount_bps between 0 and 9000 and commission_bps between 0 and 5000'
);
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('bookings', 'bookings_price_check', 'price_paise >= 0');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_service_bookings', 'kids_bookings_price_check', 'price_snapshot_paise >= 0 and material_fee_snapshot_paise >= 0');
--> statement-breakpoint
SELECT pg_temp.ruxs_add_check('kids_workshop_enrollments', 'kids_workshop_enrollments_price_check', 'price_snapshot_paise >= 0');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ledger_entries_customer_created_idx" ON "ledger_entries" ("customer_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_product_date_idx" ON "orders" ("product_id", "service_date");
