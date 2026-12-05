import { requireAdmin } from "@/lib/auth/session";
import { getSessionPolicy } from "@/features/payouts/policy";
import { SessionPolicyForm } from "@/features/payouts/components/payout-forms";
import { AdminPage, AdminPageHeader } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Payout policy" };

export default async function PayoutPolicyPage() {
  await requireAdmin();
  const policy = await getSessionPolicy();
  return (
    <AdminPage className="max-w-3xl">
      <AdminPageHeader
        title="Class and session money policy"
        description="How long earnings are held, when payouts go out, and what a late cancellation or no-show costs. Changes apply to sessions closed or cancelled from now on; earlier entries keep the rate they were posted with. Each provider's RUXs fee and free-cancellation hours are set on the provider."
        back={{ href: "/admin/payouts", label: "Payouts" }}
      />
      <SessionPolicyForm
        values={{
          holdDays: policy.holdDays,
          payoutCycle: policy.payoutCycle,
          payoutMinRupees: Math.max(1, Math.floor(policy.payoutMinPaise / 100)),
          cashCommission: policy.cashCommission,
          lateCancelChargePercent: Math.round(policy.lateCancelChargeBps / 100),
          noShowChargePercent: Math.round(policy.noShowChargeBps / 100),
          workshopCancelHours: policy.workshopCancelHours,
          autoCompleteHours: policy.autoCompleteHours,
        }}
      />
    </AdminPage>
  );
}
