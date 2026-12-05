import "server-only";
import { storeAuditLog } from "@/db/schema";
import type { getDb } from "@/db";

type Conn = Pick<ReturnType<typeof getDb>, "insert">;

/**
 * Things the admin console changes outside vendors and the RUXs Store. The names
 * never collide with the store's own entities ("order", "product", …) or with
 * "vendor" / "application", which share the same insert-only table.
 */
export const OPS_AUDIT_ENTITIES = [
  "shop_order",
  "booking",
  "ticket",
  "household",
  "kids_provider",
  "kids_review",
  "kids_service",
  "kids_workshop",
  "home_banner",
  "platform_admin",
  "platform_settings",
] as const;
export type OpsAuditEntity = (typeof OPS_AUDIT_ENTITIES)[number];

export interface OpsAuditEntry {
  /** The admin who did it. */
  actorUserId: string;
  /** "<entity>.<verb>", e.g. "shop_order.cancel". */
  action: string;
  entity: OpsAuditEntity;
  entityId: string;
  /** Reason, before/after values, a label to show in the log. Never passwords or tokens. */
  data?: Record<string, unknown>;
}

/**
 * Records an admin action in the insert-only store_audit_log (a trigger blocks
 * UPDATE/DELETE) until the general staff audit table exists. A failed write is
 * logged and swallowed: the trail must not undo a finished action.
 */
export async function writeOpsAudit(db: Conn, entry: OpsAuditEntry): Promise<void> {
  try {
    await db.insert(storeAuditLog).values({
      actorUserId: entry.actorUserId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      data: entry.data ?? {},
    });
  } catch (err) {
    console.error("[admin] ops audit write failed", entry.action, err instanceof Error ? err.message : err);
  }
}
