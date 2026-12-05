import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { and, eq, inArray } from "drizzle-orm";
import { scriptDb, scriptPool } from "@/db/script-client";
import { storeAuditLog, storeFulfilmentPartners, storeOrders } from "@/db/schema";
import { sendPartnerCancelNotice } from "@/features/store/fulfilment";
import type { StoreDb } from "@/features/store/settle";

/**
 * A partner holding a cancelled order must be told to stop, once.
 * Runs against the disposable TEST_DATABASE_URL; skips when it is unreachable.
 */
describe("partner cancel notice", () => {
  let dbAvailable = false;
  const db = scriptDb as unknown as StoreDb;
  const ts = Date.now();
  const partnerId = `test-cancel-partner-${ts}`;
  const ids = { cancelledHeld: `test-cancel-a-${ts}`, cancelledNoPartner: `test-cancel-b-${ts}`, openHeld: `test-cancel-c-${ts}`, neverEmailed: `test-cancel-d-${ts}` };

  const order = (id: string, over: Partial<typeof storeOrders.$inferInsert>) => ({
    id,
    orderNumber: `T-${id.slice(-16)}`,
    userId: `test-cancel-user-${ts}`,
    clientKey: id,
    status: "cancelled",
    paymentMode: "cod",
    paymentStatus: "unpaid",
    subtotalPaise: 10000,
    deliveryFeePaise: 0,
    totalPaise: 10000,
    customerName: "Test Parent",
    phone: "9876543210",
    address: "Flat 1, Test Society",
    ...over,
  });

  beforeAll(async () => {
    try {
      await scriptPool.query("select 1 from store_fulfilment_partners limit 1");
      dbAvailable = true;
    } catch {
      return;
    }
    await scriptDb.insert(storeFulfilmentPartners).values({ id: partnerId, name: "Cancel Test Partner", email: "partner@example.invalid" });
    await scriptDb.insert(storeOrders).values([
      order(ids.cancelledHeld, { partnerId, forwardedAt: new Date(), forwardEmailedAt: new Date(), partnerRef: "AWB-7" }),
      order(ids.cancelledNoPartner, {}),
      order(ids.openHeld, { status: "packed", partnerId, forwardedAt: new Date(), forwardEmailedAt: new Date() }),
      order(ids.neverEmailed, { partnerId, forwardedAt: new Date(), forwardEmailedAt: null }),
    ]);
  });

  afterAll(async () => {
    if (!dbAvailable) return;
    // The audit log is insert-only: its rows stay behind in the disposable database.
    await scriptDb.delete(storeOrders).where(inArray(storeOrders.id, Object.values(ids)));
    await scriptDb.delete(storeFulfilmentPartners).where(eq(storeFulfilmentPartners.id, partnerId));
  });

  const notices = (orderId: string) =>
    scriptDb.select().from(storeAuditLog).where(and(eq(storeAuditLog.entity, "order"), eq(storeAuditLog.entityId, orderId), eq(storeAuditLog.action, "order.partner_cancel_notice")));

  it("does nothing for an order no partner was sent", async () => {
    if (!dbAvailable) return;
    expect(await sendPartnerCancelNotice(db, ids.cancelledNoPartner)).toEqual({ sent: false, reason: "no_partner" });
    expect(await sendPartnerCancelNotice(db, ids.neverEmailed)).toEqual({ sent: false, reason: "no_partner" });
    expect(await notices(ids.cancelledNoPartner)).toHaveLength(0);
    expect(await notices(ids.neverEmailed)).toHaveLength(0);
  });

  it("never tells a partner to stop an order that is still live", async () => {
    if (!dbAvailable) return;
    expect(await sendPartnerCancelNotice(db, ids.openHeld)).toEqual({ sent: false, reason: "not_cancelled" });
    expect(await notices(ids.openHeld)).toHaveLength(0);
  });

  it("records the outcome for a cancelled order a partner holds, and does not repeat a sent notice", async () => {
    if (!dbAvailable) return;
    const first = await sendPartnerCancelNotice(db, ids.cancelledHeld);
    // Without an email token (laptops, CI) the send fails; either way the attempt is on record.
    expect(first.sent || first.reason === "email_failed").toBe(true);
    const rows = await notices(ids.cancelledHeld);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorUserId: "system", data: { partnerId, partnerName: "Cancel Test Partner", emailed: first.sent } });

    if (!first.sent) {
      // A failed send may be retried; once one has gone out it must not go again.
      await scriptDb.insert(storeAuditLog).values({ actorUserId: "system", action: "order.partner_cancel_notice", entity: "order", entityId: ids.cancelledHeld, data: { partnerId, emailed: true } });
    }
    expect(await sendPartnerCancelNotice(db, ids.cancelledHeld)).toEqual({ sent: false, reason: "already_notified" });
  });
});
