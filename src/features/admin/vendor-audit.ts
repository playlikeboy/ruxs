import "server-only";
import { storeAuditLog } from "@/db/schema";
import type { getDb } from "@/db";

type Conn = Pick<ReturnType<typeof getDb>, "insert">;

export interface VendorAuditEntry {
  /** The admin who did it. */
  actorUserId: string;
  /** "vendor.<verb>" or "application.<verb>", e.g. "vendor.suspend". */
  action: string;
  entity: "vendor" | "application";
  entityId: string;
  /** Reason, before/after values. Never passwords or tokens. */
  data?: Record<string, unknown>;
}

/**
 * Records an admin action on a vendor or application in the insert-only
 * store_audit_log (a trigger blocks UPDATE/DELETE), under entity "vendor" /
 * "application". The row has no FK to vendors, so it outlives a deleted store.
 * A failed write is logged and swallowed: the trail must not undo a finished action.
 */
export async function writeVendorAudit(db: Conn, entry: VendorAuditEntry): Promise<void> {
  try {
    await db.insert(storeAuditLog).values({
      actorUserId: entry.actorUserId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      data: entry.data ?? {},
    });
  } catch (err) {
    console.error("[admin] vendor audit write failed", entry.action, err instanceof Error ? err.message : err);
  }
}
