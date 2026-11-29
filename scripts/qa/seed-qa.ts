/**
 * QA-only data for the screenshot harness. Writes ONLY to the throwaway QA
 * database (default postgres://postgres:postgres@localhost:55440/postgres) and
 * refuses any non-local host, so it can never touch production.
 *
 *   bun scripts/qa/seed-qa.ts              # store catalogue + QA household (user id from .qa/user.json)
 *   bun scripts/qa/seed-qa.ts --user-id X  # explicit Hexclave user id
 *   bun scripts/qa/seed-qa.ts --store-only # only activate store products and collections
 *   bun scripts/qa/seed-qa.ts --dry-run    # run everything, then roll back
 *
 * Idempotent: every row has a deterministic id (md5 of a QA key) and uses
 * ON CONFLICT DO NOTHING / DO UPDATE. Money is integer paise.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";

export const QA_DB = process.env.QA_DATABASE_URL || "postgres://postgres:postgres@localhost:55440/postgres";

export function assertLocalDb(url: string) {
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error(`Refusing to write QA data to non-local database host "${host}"`);
  }
}

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

function qaUserId(): string | null {
  const explicit = arg("--user-id");
  if (explicit) return explicit;
  const file = path.resolve(import.meta.dir, "../../.qa/user.json");
  if (!existsSync(file)) return null;
  return (JSON.parse(readFileSync(file, "utf8")) as { id: string }).id;
}

/** Deterministic uuid for a QA row, so re-runs hit the same primary key. */
const qid = (key: string) => `md5('ruxs-qa:' || ${lit(key)})::uuid::text`;
function lit(s: string) {
  return `'${s.replace(/'/g, "''")}'`;
}

async function seedStore(c: PoolClient) {
  const { rows } = await c.query<{ id: string; slug: string }>("select id, slug from store_products order by sku");
  if (rows.length === 0) throw new Error("No store products: run `bun run db:seed:store` against the QA DB first");
  // Spread stock 5–40, one low-stock item (2) and one sold out (0).
  for (const [i, p] of rows.entries()) {
    const stock = i === 0 ? 2 : i === 1 ? 0 : 5 + ((i * 7) % 36);
    await c.query("update store_products set is_active = true, archived_at = null, stock = $2, is_featured = $3, updated_at = now() where id = $1", [
      p.id,
      stock,
      i % 3 === 2,
    ]);
  }
  const collections = [
    { slug: "qa-weekend-makers", title: "Weekend makers", subtitle: "Build something together", pick: rows.filter((_, i) => i % 2 === 0) },
    { slug: "qa-under-499", title: "Gifts under ₹499", subtitle: "Small surprises", pick: rows.filter((_, i) => i % 2 === 1) },
  ];
  for (const [ci, col] of collections.entries()) {
    await c.query(
      `insert into store_collections (id, slug, title, subtitle, is_active, sort) values (${qid("col:" + col.slug)}, $1, $2, $3, true, $4)
       on conflict (slug) do update set title = excluded.title, subtitle = excluded.subtitle, is_active = true`,
      [col.slug, col.title, col.subtitle, ci]
    );
    for (const [pi, p] of col.pick.entries()) {
      await c.query(
        `insert into store_collection_products (collection_id, product_id, sort)
         select id, $2, $3 from store_collections where slug = $1 on conflict do nothing`,
        [col.slug, p.id, pi]
      );
    }
  }
  console.log(`✓ store: ${rows.length} products active, 2 collections`);
}

async function one<T extends Record<string, unknown>>(c: PoolClient, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await c.query<T>(sql, params);
  if (!rows[0]) throw new Error(`QA seed lookup found nothing: ${sql.slice(0, 80)}`);
  return rows[0];
}

async function seedHousehold(c: PoolClient, userId: string) {
  const name = "QA Parent";
  const phone = "+919000000001";
  const addr = { society: "Green Acres", tower: "B", floor: "3", flat: "304", landmark: "Near Morabadi Ground", area: "Morabadi", city: "Ranchi" };
  const address = `Flat 304, Tower B, Green Acres, Morabadi, Ranchi`;

  await c.query(
    `insert into consumers (user_id, name, phone, email, society, tower, floor, flat, landmark, area, city, latitude, longitude)
     values ($1,$2,$3,'qa-bot@ruxs.in',$4,$5,$6,$7,$8,$9,$10,23.3868,85.3340)
     on conflict (user_id) do update set name = excluded.name, latitude = excluded.latitude, longitude = excluded.longitude, updated_at = now()`,
    [userId, name, phone, addr.society, addr.tower, addr.floor, addr.flat, addr.landmark, addr.area, addr.city]
  );

  // A vendor-scoped customer row per store the household uses (as ensureCustomer() would create).
  const customerFor = async (slug: string) => {
    const v = await one<{ id: string }>(c, "select id from vendors where slug = $1", [slug]);
    await c.query(
      `insert into customers (id, vendor_id, user_id, name, phone, society, tower, floor, flat, link_token_hash)
       values (${qid("cust:" + slug)}, $1, $2, $3, $4, $5, $6, $7, $8, md5('ruxs-qa-link:' || $1))
       on conflict (id) do nothing`,
      [v.id, userId, name, phone, addr.society, addr.tower, addr.floor, addr.flat]
    );
    const cust = await one<{ id: string }>(c, `select ${qid("cust:" + slug)} as id`);
    return { vendorId: v.id, customerId: cust.id };
  };

  // Subscriptions: a lunch thali and daily milk, started three weeks ago, with delivered history.
  const subs = [
    { key: "sub:thali", slug: "maa-annapurna-rasoi-ranchi", product: "Veg Lunch Thali", days: "{mon,tue,wed,thu,fri,sat}" },
    { key: "sub:milk", slug: "gwala-fresh-dairy-ranchi", product: "Cow Milk 1L", days: "{mon,tue,wed,thu,fri,sat,sun}" },
  ];
  for (const s of subs) {
    const { vendorId, customerId } = await customerFor(s.slug);
    const p = await one<{ id: string; price_paise: number; shift: string }>(
      c,
      "select id, price_paise, shift from products where vendor_id = $1 and name = $2 limit 1",
      [vendorId, s.product]
    );
    await c.query(
      `insert into subscriptions (id, vendor_id, customer_id, product_id, qty, days, starts_on)
       values (${qid(s.key)}, $1, $2, $3, 1, $4, (now() at time zone 'Asia/Kolkata')::date - 21)
       on conflict (id) do nothing`,
      [vendorId, customerId, p.id, s.days]
    );
    // 14 past days of subscription orders: mostly delivered, one skipped, one late skip.
    await c.query(
      `insert into orders (id, vendor_id, customer_id, product_id, subscription_id, service_date, shift, qty, unit_price_paise, status, delivered_at)
       select md5('ruxs-qa:' || $6 || ':' || d)::uuid::text, $1, $2, $3, ${qid(s.key)}, d, $4, 1, $5,
              case when extract(day from d)::int % 9 = 0 then 'skipped' when extract(day from d)::int % 13 = 0 then 'late_skip' else 'delivered' end,
              case when extract(day from d)::int % 9 = 0 or extract(day from d)::int % 13 = 0 then null else d + time '12:30' end
       from generate_series((now() at time zone 'Asia/Kolkata')::date - 14, (now() at time zone 'Asia/Kolkata')::date - 1, interval '1 day') g(d)
       on conflict do nothing`,
      [vendorId, customerId, p.id, p.shift, p.price_paise, s.key]
    );
  }

  // One-time cart orders: one delivered last week, one placed for tomorrow.
  const shop = [
    { key: "shop:1", slug: "morabadi-daily-needs", items: [["Brown Bread 400g", 2], ["Eggs (12)", 1]], status: "delivered", days: -6, mode: "cod", paid: "paid" },
    { key: "shop:2", slug: "doranda-tiffin-point", items: [["Veg Thali", 2]], status: "placed", days: 1, mode: "monthly_bill", paid: "unpaid" },
  ] as const;
  for (const [i, o] of shop.entries()) {
    const { vendorId, customerId } = await customerFor(o.slug);
    const lines: { id: string; name: string; price: number; qty: number }[] = [];
    for (const [pname, qty] of o.items) {
      const p = await one<{ id: string; price_paise: number }>(c, "select id, price_paise from products where vendor_id = $1 and name = $2", [vendorId, pname]);
      lines.push({ id: p.id, name: pname, price: p.price_paise, qty });
    }
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
    await c.query(
      `insert into shop_orders (id, number, client_key, vendor_id, customer_id, user_id, status, payment_mode, payment_status, subtotal_paise, total_paise,
         deliver_on, slot, address, accepted_at, delivered_at, created_at)
       values (${qid(o.key)}, $1, $2, $3, $4, $5, $6, $7, $8, $9, $9, (now() at time zone 'Asia/Kolkata')::date + $10::int, 'morning', $11,
         case when $6 = 'delivered' then now() + ($10::int || ' days')::interval end,
         case when $6 = 'delivered' then now() + ($10::int || ' days')::interval end,
         now() + (least($10::int, 0) || ' days')::interval - interval '1 hour')
       on conflict (id) do nothing`,
      [`QA-${1001 + i}`, `qa-${o.key}`, vendorId, customerId, userId, o.status, o.mode, o.paid, subtotal, o.days, address]
    );
    for (const l of lines) {
      await c.query(
        `insert into shop_order_items (id, order_id, vendor_id, product_id, name, unit_price_paise, qty, line_total_paise)
         values (${qid(o.key + ":" + l.id)}, ${qid(o.key)}, $1, $2, $3, $4, $5, $6) on conflict do nothing`,
        [vendorId, l.id, l.name, l.price, l.qty, l.price * l.qty]
      );
    }
  }

  // RUXs Store order (shipped kit).
  const sp = await one<{ id: string; name: string; price_paise: number }>(c, "select id, name, price_paise from store_products where is_active order by sku offset 2 limit 1");
  await c.query(
    `insert into store_orders (id, order_number, user_id, client_key, status, payment_mode, payment_status, subtotal_paise, delivery_fee_paise, total_paise,
       customer_name, customer_email, phone, address, ship_line1, ship_city, ship_state, ship_pincode, eta_min_days, eta_max_days, placed_at, packed_at, shipped_at)
     values (${qid("store:1")}, 'RS-QA-0001', $1, 'qa-store-1', 'out_for_delivery', 'online', 'paid', $2, 0, $2,
       $3, 'qa-bot@ruxs.in', $4, $5, 'Flat 304, Tower B, Green Acres', 'Ranchi', 'Jharkhand', '834008', 1, 2,
       now() - interval '2 days', now() - interval '1 day', now() - interval '3 hours')
     on conflict (id) do nothing`,
    [userId, sp.price_paise, name, phone, address]
  );
  await c.query(
    `insert into store_order_items (id, order_id, product_id, name, unit_price_paise, qty, line_total_paise)
     values (${qid("store:1:item")}, ${qid("store:1")}, $1, $2, $3, 1, $3) on conflict do nothing`,
    [sp.id, sp.name, sp.price_paise]
  );
  await c.query(`insert into store_wishlist (user_id, product_id) select $1, id from store_products where is_active order by sku offset 4 limit 2 on conflict do nothing`, [userId]);

  // Kids: one child, an upcoming class booking and a workshop enrollment.
  await c.query(
    `insert into kids_children (id, guardian_user_id, display_name, birth_year, school_class, activity_notes)
     values (${qid("child:1")}, $1, 'Aarav', extract(year from now())::int - 8, 'Class 3', 'Loves robots and drawing. No allergies.')
     on conflict (id) do nothing`,
    [userId]
  );
  const ks = await one<{ id: string; vendor_id: string; price_paise: number; material_fee_paise: number; duration_minutes: number }>(
    c,
    "select id, vendor_id, price_paise, material_fee_paise, duration_minutes from kids_services where slug = 'junior-lego-robotics-mechanisms-trial-class-60-min' limit 1"
  );
  await c.query(
    `insert into kids_service_bookings (id, number, client_key, service_id, vendor_id, guardian_user_id, child_id, starts_at, ends_at, delivery_mode,
       price_snapshot_paise, material_fee_snapshot_paise, payment_status, booking_status)
     values (${qid("kbk:1")}, 'KBK-QA-0001', 'qa-kbk-1', $1, $2, $3, ${qid("child:1")},
       (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '3 days 11 hours') at time zone 'Asia/Kolkata',
       (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '3 days 11 hours' + ($4::int || ' minutes')::interval) at time zone 'Asia/Kolkata',
       'studio', $5, $6, 'paid', 'confirmed')
     on conflict (id) do nothing`,
    [ks.id, ks.vendor_id, userId, ks.duration_minutes, ks.price_paise, ks.material_fee_paise]
  );
  await c.query(
    `insert into kids_workshop_enrollments (id, workshop_id, child_id, guardian_user_id, status, price_snapshot_paise, payment_status)
     select ${qid("enrol:1")}, id, ${qid("child:1")}, $1, 'confirmed', price_paise, 'paid' from kids_workshops
     where slug = 'weekend-mars-rover-robotics-bootcamp' on conflict do nothing`,
    [userId]
  );

  // Adult service booking (trainer trial at home, in two days at 07:00 IST).
  {
    const { vendorId, customerId } = await customerFor("fitwithankit-ranchi");
    const svc = await one<{ id: string; price_paise: number; duration_minutes: number }>(
      c,
      "select id, price_paise, duration_minutes from services where vendor_id = $1 order by price_paise limit 1",
      [vendorId]
    );
    await c.query(
      `insert into bookings (id, number, client_key, vendor_id, customer_id, user_id, service_id, starts_at, ends_at, mode, address, price_paise, payment_mode, payment_status, status)
       values (${qid("bk:1")}, 'BK-QA-0001', 'qa-bk-1', $1, $2, $3, $4,
         (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '2 days 7 hours') at time zone 'Asia/Kolkata',
         (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '2 days 7 hours' + ($5::int || ' minutes')::interval) at time zone 'Asia/Kolkata',
         'home', $6, $7, 'pay_at_session', 'unpaid', 'confirmed')
       on conflict (id) do nothing`,
      [vendorId, customerId, userId, svc.id, svc.duration_minutes, address, svc.price_paise]
    );
  }

  // Holiday passes and one purchase.
  await c.query(
    `insert into kids_holiday_passes (id, name, description, eligible_scope, credits_total, price_paise, validity_days, terms) values
       ('holiday-explorer-4x', 'Holiday Explorer Pass (4 sessions)', 'Any 4 studio classes or workshops. Valid 30 days.', 'all', 4, 149900, 30, '1 credit per session.'),
       ('weekend-mastery-8x', 'Weekend Activity Pass (8 sessions)', '8 activity credits across partner studios. Valid 60 days.', 'all', 8, 279900, 60, 'Cancel up to 12 hours before without losing credits.')
     on conflict (id) do nothing`
  );
  await c.query(
    `insert into kids_pass_purchases (id, guardian_user_id, pass_id, purchased_credits, remaining_credits, purchase_price_paise, valid_from, valid_until, payment_status)
     values (${qid("pass:1")}, $1, 'holiday-explorer-4x', 4, 3, 149900, now() - interval '5 days', now() + interval '25 days', 'paid')
     on conflict (id) do nothing`,
    [userId]
  );

  // A support ticket about the delivered cart order.
  const shopVendor = await one<{ id: string; name: string }>(c, "select id, name from vendors where slug = 'morabadi-daily-needs'");
  await c.query(
    `insert into support_tickets (id, number, user_id, user_name, user_phone, user_email, vendor_id, vendor_name, category, subject, description, order_id, status, priority)
     values (${qid("ticket:1")}, 'TK-QA-00001', $1, $2, $3, 'qa-bot@ruxs.in', $4, $5, 'order_dispute', 'Eggs tray had two cracked eggs',
       'Two of the twelve eggs were cracked on arrival. Photo shared with the store.', ${qid("shop:1")}, 'open', 'medium')
     on conflict (id) do nothing`,
    [userId, name, phone, shopVendor.id, shopVendor.name]
  );
  console.log("✓ household data for QA user");
}

async function main() {
  assertLocalDb(QA_DB);
  const pool = new Pool({ connectionString: QA_DB });
  const c = await pool.connect();
  try {
    await c.query("begin");
    await seedStore(c);
    if (!args.includes("--store-only")) {
      const userId = qaUserId();
      if (!userId) throw new Error("No QA user id: run `bun scripts/qa/hexclave.ts` first or pass --user-id");
      await seedHousehold(c, userId);
    }
    await c.query(args.includes("--dry-run") ? "rollback" : "commit");
    if (args.includes("--dry-run")) console.log("dry run: rolled back");
  } catch (err) {
    await c.query("rollback");
    throw err;
  } finally {
    c.release();
    await pool.end();
  }
}

if (import.meta.main) await main();
