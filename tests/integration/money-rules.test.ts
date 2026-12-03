/**
 * Money and count rules against a disposable database: a late skip that lands
 * before the cron tick still pays the late fee, and the integrity CHECKs from
 * migration 0026 refuse impossible money rows.
 */
import { beforeAll, describe, expect, it } from "bun:test";
import { and, eq } from "drizzle-orm";
import crypto from "crypto";
import { scriptDb, scriptPool } from "@/db/script-client";
import { customers, dayChanges, ledgerEntries, orders, products, subscriptions, vendors } from "@/db/schema";
import { writeDayChange } from "@/features/day-changes/household";
import { todayIST } from "@/core/time";

const ts = `${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`;
const today = todayIST();
const ALL_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
let dbAvailable = false;
let n = 0;

async function setup(lateRule: "full" | "half") {
  const [v] = await scriptDb
    .insert(vendors)
    .values({
      slug: `money-${lateRule}-${ts}-${++n}`,
      name: "Money Rules Kitchen",
      phone: "+919900000001",
      upiVpa: "money@upi",
      city: "Ranchi",
      area: "Lalpur",
      status: "active",
      vendorType: "tiffin",
      businessType: "delivery",
      categoryId: "tiffin",
    })
    .returning();
  const [p] = await scriptDb
    .insert(products)
    .values({ vendorId: v!.id, name: "Thali", kind: "tiffin", shift: "lunch", pricePaise: 9001, cutoffAt: "00:00", lateRule })
    .returning();
  const [c] = await scriptDb
    .insert(customers)
    .values({
      vendorId: v!.id,
      name: "Late Tapper",
      phone: "+919900000002",
      society: "S",
      tower: "T",
      floor: "1",
      flat: "101",
      linkTokenHash: crypto.randomBytes(16).toString("hex"),
    })
    .returning();
  const [s] = await scriptDb
    .insert(subscriptions)
    .values({ vendorId: v!.id, customerId: c!.id, productId: p!.id, qty: 2, days: ALL_DAYS, startsOn: today })
    .returning();
  return { vendor: v!, product: p!, customer: c!, sub: s! };
}

beforeAll(async () => {
  scriptPool.on("error", () => {});
  try {
    (await scriptPool.connect()).release();
    dbAvailable = true;
  } catch {
    console.warn("No test database; skipping money-rules integration tests.");
  }
});

describe("late skip before the cron tick", () => {
  it("locks the count first, so the skip is charged as late, not stored as a free skip", async () => {
    if (!dbAvailable) return;
    const { vendor, product, customer, sub } = await setup("half");
    // No cron tick has run: there is no order for today yet.
    expect(await scriptDb.select().from(orders).where(eq(orders.subscriptionId, sub.id))).toHaveLength(0);

    const tap = () =>
      writeDayChange({
        vendorId: vendor.id,
        subscriptionId: sub.id,
        serviceDate: today,
        kind: "skip",
        qty: 0,
        source: "link",
        isLate: true,
        receivedAt: new Date(),
        product: { id: product.id, name: product.name, lateRule: product.lateRule },
        actorId: customer.id,
      });
    await tap();
    await tap(); // a repeated tap is a no-op

    const [order] = await scriptDb.select().from(orders).where(and(eq(orders.subscriptionId, sub.id), eq(orders.serviceDate, today)));
    expect(order?.status).toBe("late_skip");
    expect(order?.qty).toBe(2); // the count stays locked; only the charge changes

    const fees = await scriptDb.select().from(ledgerEntries).where(eq(ledgerEntries.customerId, customer.id));
    expect(fees).toHaveLength(1);
    expect(fees[0]!.type).toBe("late_fee");
    expect(fees[0]!.amountPaise).toBe(9001); // half of 2 × 9001, rounded half up

    const [dc] = await scriptDb.select().from(dayChanges).where(eq(dayChanges.subscriptionId, sub.id));
    expect(dc?.isLate).toBe(true);
  });
});

describe("money integrity constraints (0026)", () => {
  const expectRejected = async (run: () => Promise<unknown>) => {
    let failed = false;
    try {
      await run();
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  };

  it("refuses negative prices, deposits and quantities", async () => {
    if (!dbAvailable) return;
    const { vendor, sub } = await setup("full");
    await expectRejected(() =>
      scriptDb.insert(products).values({ vendorId: vendor.id, name: "Bad", kind: "tiffin", shift: "lunch", pricePaise: -1, cutoffAt: "10:00" })
    );
    await expectRejected(() =>
      scriptDb.insert(products).values({ vendorId: vendor.id, name: "Bad", kind: "tiffin", shift: "lunch", pricePaise: 100, depositPaise: -5, cutoffAt: "10:00" })
    );
    await expectRejected(() => scriptDb.update(subscriptions).set({ qty: 0 }).where(eq(subscriptions.id, sub.id)));
    await expectRejected(() =>
      scriptDb.insert(dayChanges).values({ vendorId: vendor.id, subscriptionId: sub.id, serviceDate: today, kind: "qty", qty: -1 })
    );
  });

  it("refuses a ledger amount whose sign contradicts its type", async () => {
    if (!dbAvailable) return;
    const { vendor, customer } = await setup("full");
    const row = (type: string, amountPaise: number) => ({
      vendorId: vendor.id,
      customerId: customer.id,
      type,
      amountPaise,
      idempotencyKey: `test:${crypto.randomUUID()}`,
      createdBy: "test",
    });
    await expectRejected(() => scriptDb.insert(ledgerEntries).values(row("payment", 500)));
    await expectRejected(() => scriptDb.insert(ledgerEntries).values(row("delivery", -500)));
    await expectRejected(() => scriptDb.insert(ledgerEntries).values(row("late_fee", -1)));
    await expectRejected(() => scriptDb.insert(ledgerEntries).values(row("deposit_refund", 100)));
    // Adjustments go either way; payments are credits.
    await scriptDb.insert(ledgerEntries).values(row("adjustment", -250));
    await scriptDb.insert(ledgerEntries).values(row("adjustment", 250));
    await scriptDb.insert(ledgerEntries).values(row("payment", -500));
  });
});
