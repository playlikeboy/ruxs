import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { vendorLedgerEntries } from "@/db/schema";
import type { SessionKind } from "@/core/session-lifecycle";
import type { LedgerDraft } from "@/core/session-money";

type Db = ReturnType<typeof getDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Writer = Pick<Db, "insert" | "select" | "execute">;

/**
 * Inserts provider-ledger entries. Each draft carries its idempotency key, so
 * a replayed action or two racing ones post once. Returns how many were new.
 * `vendorId` must come from the session row or requireVendorAccess(), never from input.
 */
export async function postLedgerEntries(
  db: Writer,
  input: { vendorId: string; sourceKind: SessionKind | "payout" | "manual"; sourceId: string | null; drafts: LedgerDraft[]; createdBy: string; notes?: string | null; at: Date }
): Promise<number> {
  if (input.drafts.length === 0) return 0;
  const inserted = await db
    .insert(vendorLedgerEntries)
    .values(
      input.drafts.map((d) => ({
        vendorId: input.vendorId,
        type: d.type,
        sourceKind: input.sourceKind,
        sourceId: input.sourceId,
        amountPaise: d.amountPaise,
        grossPaise: d.grossPaise,
        rateBps: d.rateBps,
        availableAt: d.availableAt,
        notes: input.notes ?? null,
        idempotencyKey: d.key,
        createdBy: input.createdBy,
        // The app clock stamps both times, so "available at once" entries never look held.
        createdAt: input.at,
      }))
    )
    .onConflictDoNothing({ target: vendorLedgerEntries.idempotencyKey })
    .returning({ id: vendorLedgerEntries.id });
  return inserted.length;
}

/** What the ledger holds for one session, as positive paise, net of reversals. */
export async function sessionPosted(db: Pick<Db, "select">, kind: SessionKind, id: string) {
  const rows = await db
    .select({ type: vendorLedgerEntries.type, amountPaise: vendorLedgerEntries.amountPaise })
    .from(vendorLedgerEntries)
    .where(and(eq(vendorLedgerEntries.sourceKind, kind), eq(vendorLedgerEntries.sourceId, id)));
  const sum = (types: string[]) => rows.filter((r) => types.includes(r.type)).reduce((n, r) => n + r.amountPaise, 0);
  return {
    earningPaise: sum(["earning", "earning_reversal"]),
    commissionPaise: 0 - sum(["commission", "commission_reversal"]),
    feePaise: 0 - sum(["payment_fee", "payment_fee_reversal"]),
    reversed: rows.some((r) => r.type.endsWith("_reversal")),
  };
}

/** Ledger entries for a set of sessions of one kind, grouped by session id. */
export async function entriesForSessions(db: Pick<Db, "select">, kind: SessionKind, ids: string[]) {
  const out = new Map<string, (typeof vendorLedgerEntries.$inferSelect)[]>();
  if (ids.length === 0) return out;
  const rows = await db
    .select()
    .from(vendorLedgerEntries)
    .where(and(eq(vendorLedgerEntries.sourceKind, kind), inArray(vendorLedgerEntries.sourceId, ids)));
  for (const r of rows) {
    if (!r.sourceId) continue;
    const list = out.get(r.sourceId);
    if (list) list.push(r);
    else out.set(r.sourceId, [r]);
  }
  return out;
}

/**
 * Heals the ledger: any prepaid adult session that was closed without an
 * earning entry gets one now. Same rule and keys as the 0027 backfill, so it
 * can run any number of times (cron tick, before each batch) and never double.
 * Sessions closed by current code already have their entries and are skipped by the key.
 */
export async function reconcileSessionLedger(db: Pick<Db, "execute">, holdDays: number): Promise<void> {
  await db.execute(sql`
    INSERT INTO vendor_ledger_entries (vendor_id, type, source_kind, source_id, amount_paise, gross_paise, rate_bps, available_at, notes, idempotency_key, created_by, created_at)
    SELECT b.vendor_id, 'earning', 'booking', b.id, b.price_paise - b.refund_paise, b.price_paise - b.refund_paise, NULL,
           coalesce(b.closed_at, b.updated_at) + make_interval(days => ${holdDays}), 'Session ' || b.number,
           'sess:booking:' || b.id || ':earning', 'system:reconcile', coalesce(b.closed_at, b.updated_at)
      FROM bookings b
     WHERE b.status IN ('done', 'no_show') AND b.payment_mode = 'online' AND b.payment_status IN ('paid', 'refund_due', 'refunded')
       AND b.price_paise - b.refund_paise > 0
       AND EXISTS (SELECT 1 FROM payments p WHERE p.booking_id = b.id AND p.status = 'paid')
       AND NOT EXISTS (SELECT 1 FROM vendor_ledger_entries e WHERE e.source_kind = 'booking' AND e.source_id = b.id)
    ON CONFLICT (idempotency_key) DO NOTHING`);
  await db.execute(sql`
    INSERT INTO vendor_ledger_entries (vendor_id, type, source_kind, source_id, amount_paise, gross_paise, rate_bps, available_at, notes, idempotency_key, created_by, created_at)
    SELECT e.vendor_id, 'commission', 'booking', e.source_id, -((e.gross_paise::bigint * v.commission_bps) / 10000)::integer, e.gross_paise, v.commission_bps,
           e.available_at, 'RUXs fee', 'sess:booking:' || e.source_id || ':commission', 'system:reconcile', e.created_at
      FROM vendor_ledger_entries e
      JOIN vendors v ON v.id = e.vendor_id
     WHERE e.type = 'earning' AND e.source_kind = 'booking' AND e.created_by = 'system:reconcile'
       AND (e.gross_paise::bigint * v.commission_bps) / 10000 > 0
    ON CONFLICT (idempotency_key) DO NOTHING`);
}
