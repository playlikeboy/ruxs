import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@/core/money";
import { getPayoutBatch } from "@/features/payouts/queries";
import { ApproveBatchButton, CancelBatchButton, FailPayoutButton, MarkPayoutPaidButton, RejectPayoutButton, ReversePayoutButton, StartBatchButton } from "@/features/payouts/components/payout-buttons";
import { BATCH_STATUS, EVENT_LABEL, PAYOUT_STATUS, SCOPE_LABEL, fmtDayTime, fmtPeriod } from "@/features/payouts/labels";
import { AdminChip, AdminFact, AdminPage, AdminPageHeader, AdminSection } from "@/features/admin/components/admin-ui";

export const metadata = { title: "Payout batch" };

const NEXT_STEP: Record<string, string> = {
  draft: "Check each amount and UPI ID, remove anyone who should wait, then approve.",
  approved: "Send each transfer, then record its UTR. A transfer that bounces is marked failed.",
  processing: "Record the UTR for each transfer as it completes.",
  paid: "Every payout in this batch is settled.",
  failed: "No payout in this batch went through. The money is back in each provider's balance.",
  cancelled: "This batch was cancelled. Nothing was sent.",
};

export default async function PayoutBatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getPayoutBatch(id);
  if (!data) notFound();
  const { batch, lines, events } = data;
  // Removed and failed lines sent nothing, so they are not part of the total (same rule as the list).
  const live = lines.filter((l) => l.payout.status !== "rejected" && l.payout.status !== "failed");
  const drafts = lines.filter((l) => l.payout.status === "draft");
  const approved = lines.filter((l) => l.payout.status === "approved");
  const total = live.reduce((n, l) => n + l.payout.amountPaise, 0);
  const paid = lines.filter((l) => l.payout.status === "paid").reduce((n, l) => n + l.payout.amountPaise, 0);
  const status = BATCH_STATUS[batch.status];
  const vendorName = new Map(lines.map((l) => [l.payout.id, l.vendorName]));

  return (
    <AdminPage>
      <AdminPageHeader
        title={`Payouts for ${fmtPeriod(batch.periodStart, batch.periodEnd)}`}
        description={NEXT_STEP[batch.status]}
        back={{ href: "/admin/payouts", label: "Payouts" }}
        actions={
          <>
            {batch.status === "draft" && <CancelBatchButton batchId={batch.id} />}
            {approved.length > 0 && <StartBatchButton batchId={batch.id} />}
            {drafts.length > 0 && <ApproveBatchButton batchId={batch.id} count={drafts.length} totalLabel={formatINR(drafts.reduce((n, l) => n + l.payout.amountPaise, 0))} />}
          </>
        }
      />

      <dl className="grid grid-cols-2 gap-4 rounded-card border border-line bg-surface p-4 sm:grid-cols-3 lg:grid-cols-6">
        <AdminFact label="Status">
          <AdminChip tone={status?.tone}>{status?.label ?? batch.status}</AdminChip>
        </AdminFact>
        <AdminFact label="Batch">{batch.number}</AdminFact>
        <AdminFact label="Providers">{SCOPE_LABEL[batch.scope] ?? batch.scope}</AdminFact>
        <AdminFact label="Counts money available by">{fmtDayTime(batch.cutoffAt)}</AdminFact>
        <AdminFact label="Total">
          <span className="font-semibold tabular-nums">{formatINR(total)}</span> · {live.length} {live.length === 1 ? "payout" : "payouts"}
        </AdminFact>
        <AdminFact label="Paid so far">
          <span className="font-semibold tabular-nums">{formatINR(paid)}</span>
        </AdminFact>
      </dl>

      <AdminSection title="Payouts in this batch" aside="Sessions − fee + carried in and other = payout">
        <ul className="divide-y divide-line">
          {lines.map(({ payout, vendorName: name, currentUpi, period }) => {
            const s = PAYOUT_STATUS[payout.status];
            const upi = payout.upiVpa ?? currentUpi;
            return (
              <li key={payout.id} className="grid gap-3 px-4 py-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_auto] lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/payouts/providers/${payout.vendorId}`} className="text-sm font-semibold underline-offset-2 hover:underline">
                      {name}
                    </Link>
                    <AdminChip tone={s?.tone}>{s?.label ?? payout.status}</AdminChip>
                  </div>
                  <p className="mt-1 break-all text-xs text-muted">
                    UPI {upi || "missing"}
                    {payout.upiVpa && currentUpi && payout.upiVpa !== currentUpi ? ` (changed since to ${currentUpi})` : ""}
                  </p>
                  {(payout.reference || payout.failureReason || payout.note) && (
                    <p className="mt-0.5 break-words text-xs text-muted">{[payout.reference ? `UTR ${payout.reference}` : null, payout.failureReason, payout.note].filter(Boolean).join(" · ")}</p>
                  )}
                </div>
                <dl className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <dt className="text-muted">Cleared this period</dt>
                    <dd className="mt-0.5 tabular-nums text-ink">
                      {period.sessions} {period.sessions === 1 ? "session" : "sessions"} · {formatINR(period.grossPaise)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">RUXs fee</dt>
                    <dd className="mt-0.5 tabular-nums text-ink">{period.feePaise > 0 ? `− ${formatINR(period.feePaise)}` : formatINR(0)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Carried in and other</dt>
                    <dd className={`mt-0.5 tabular-nums ${period.otherPaise < 0 ? "text-bad" : "text-ink"}`}>
                      {period.otherPaise < 0 ? `− ${formatINR(-period.otherPaise)}` : formatINR(period.otherPaise)}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  <span className="mr-1 text-base font-bold tabular-nums text-ink">{formatINR(payout.amountPaise)}</span>
                  {payout.status === "draft" && <RejectPayoutButton payoutId={payout.id} label="Remove" />}
                  {(payout.status === "approved" || payout.status === "processing") && (
                    <>
                      <FailPayoutButton payoutId={payout.id} />
                      <MarkPayoutPaidButton payoutId={payout.id} amountLabel={formatINR(payout.amountPaise)} to={upi} />
                    </>
                  )}
                  {payout.status === "paid" && <ReversePayoutButton payoutId={payout.id} amountLabel={formatINR(payout.amountPaise)} />}
                </div>
              </li>
            );
          })}
        </ul>
      </AdminSection>

      <AdminSection title="Audit trail" aside="Latest first">
        <ol className="divide-y divide-line text-sm">
          {events.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5">
              <span className="min-w-0">
                <span className="font-medium text-ink">{EVENT_LABEL[e.action] ?? e.action}</span>
                {e.payoutId && vendorName.get(e.payoutId) ? <span className="text-muted"> · {vendorName.get(e.payoutId)}</span> : null}
                {e.note ? <span className="break-words text-muted"> · {e.note}</span> : null}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{fmtDayTime(e.createdAt)}</span>
            </li>
          ))}
        </ol>
      </AdminSection>
    </AdminPage>
  );
}
