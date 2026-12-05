import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { platformSettings } from "@/db/schema";
import { DEFAULT_SESSION_POLICY, type SessionPolicy } from "@/core/session-money";

type Reader = Pick<ReturnType<typeof getDb>, "select">;

/** The class and session money policy from the single platform_settings row (spec §8). */
export async function getSessionPolicy(database?: Reader): Promise<SessionPolicy> {
  const [row] = await (database ?? getDb()).select().from(platformSettings).where(eq(platformSettings.id, 1)).limit(1);
  if (!row) return DEFAULT_SESSION_POLICY;
  const cycle = row.sessionPayoutCycle;
  return {
    holdDays: row.sessionHoldDays,
    cashCommission: row.sessionCashCommission,
    lateCancelChargeBps: row.sessionLateCancelChargeBps,
    noShowChargeBps: row.sessionNoShowChargeBps,
    workshopCancelHours: row.sessionWorkshopCancelHours,
    autoCompleteHours: row.sessionAutoCompleteHours,
    paymentFeeBps: row.sessionPaymentFeeBps,
    payoutMinPaise: row.sessionPayoutMinPaise,
    payoutCycle: cycle === "fortnightly" || cycle === "monthly" ? cycle : "weekly",
  };
}
