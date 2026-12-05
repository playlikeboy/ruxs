import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@/core/money";
import { todayIST } from "@/core/time";
import { getProviderStatement } from "@/features/payouts/queries";
import { AdjustLedgerForm } from "@/features/payouts/components/payout-forms";
import { RefundSessionButton } from "@/features/payouts/components/payout-buttons";
import { LEDGER_TYPE, PAYOUT_STATUS, SETTLEMENT, fmtDay, fmtDayTime, fmtDayYear, fmtMonth, fmtPeriod, recentMonths } from "@/features/payouts/labels";
import { AdminChip, AdminEmpty, AdminFact, AdminFilterBar, AdminPage, AdminPageHeader, AdminSection, FilterSelect, adminTable } from "@/features/admin/components/admin-ui";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Provider statement" };

const signed = (paise: number) => (paise < 0 ? `− ${formatINR(-paise)}` : formatINR(paise));

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm ${strong ? "font-semibold" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

export default async function ProviderStatementPage({ params, searchParams }: { params: Promise<{ vendorId: string }>; searchParams: Promise<{ month?: string }> }) {
  const { vendorId } = await params;
  const { month: monthParam } = await searchParams;
  const data = await getProviderStatement(vendorId, monthParam);
  if (!data) notFound();
  const { vendor, balance, statement, month, payouts, ledger, policy } = data;
  const totals = statement.totals;
  const base = `/admin/payouts/providers/${vendor.id}`;

  return (
    <AdminPage>
      <AdminPageHeader
        title={vendor.name}
        description={`Statement and ledger. RUXs fee ${vendor.commissionBps / 100}% · UPI ${vendor.upiVpa || "missing"}`}
        back={{ href: "/admin/payouts", label: "Payouts" }}
        actions={
          <Link href={`/admin/vendors/${vendor.id}`} className={buttonClass("secondary", "md")}>
            Open provider
          </Link>
        }
      />

      <dl className="grid grid-cols-2 gap-4 rounded-card border border-line bg-surface p-4 sm:grid-cols-3 lg:grid-cols-6">
        <AdminFact label="Available now">
          <span className="text-base font-bold tabular-nums">{formatINR(balance.availablePaise)}</span>
        </AdminFact>
        <AdminFact label="On hold">
          <span className="tabular-nums">{formatINR(Math.max(0, balance.onHoldPaise))}</span>
        </AdminFact>
        <AdminFact label="In open payout">
          <span className="tabular-nums">{formatINR(balance.reservedPaise)}</span>
        </AdminFact>
        <AdminFact label="Paid online, not delivered">
          <span className="tabular-nums">{formatINR(balance.pendingPaise)}</span>
        </AdminFact>
        <AdminFact label="Paid out">
          <span className="tabular-nums">{formatINR(balance.paidOutPaise)}</span>
        </AdminFact>
        <AdminFact label="Owes RUXs">
          <span className={`tabular-nums ${balance.owedPaise > 0 ? "font-semibold text-bad" : ""}`}>{formatINR(balance.owedPaise)}</span>
        </AdminFact>
      </dl>

      <AdminFilterBar action={base} clearHref={base} filtered={Boolean(monthParam)}>
        <FilterSelect name="month" label="Statement month" defaultValue={month.month} options={recentMonths(todayIST(), 18).map((m) => ({ value: m, label: fmtMonth(m) }))} />
      </AdminFilterBar>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <AdminSection title={`Statement · ${fmtMonth(month.month)}`} aside="From the ledger">
          <dl className="divide-y divide-line">
            <Line label="Opening balance" value={signed(statement.openingPaise)} />
            <Line label={`Sessions (${totals.sessions})`} value={signed(totals.grossPaise)} />
            <Line label="RUXs fee on sessions" value={signed(0 - totals.commissionPaise - totals.feePaise)} />
            <Line label="Orders and bills, after fee" value={signed(statement.collectionsPaise)} />
            <Line label="Adjustments" value={signed(totals.adjustmentsPaise)} />
            <Line label="Paid out" value={signed(0 - totals.paidPaise)} />
            <Line label="Closing balance" value={signed(statement.closingPaise)} strong />
          </dl>
        </AdminSection>

        <AdminSection title="Sessions in this month" aside={`${statement.rows.length} with money on the ledger`}>
          {statement.rows.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">No session earned or reversed money in this month.</p>
          ) : (
            <ul className="divide-y divide-line">
              {statement.rows.map((s) => (
                <li key={`${s.kind}:${s.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate font-medium text-ink">
                      {s.title} {s.number ? <span className="font-normal text-muted">· {s.number}</span> : null}
                    </p>
                    <p className="text-xs tabular-nums text-muted">
                      {[s.who, s.when ? fmtDay(s.when) : null, `${formatINR(s.grossPaise)} − ${formatINR(s.commissionPaise + s.feePaise)} fee`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold tabular-nums">{signed(s.netPaise)}</span>
                    {s.reversed ? <AdminChip tone="bad">Refunded</AdminChip> : <AdminChip tone={SETTLEMENT[s.state].tone}>{s.state === "on_hold" ? `On hold until ${fmtDay(s.availableAt)}` : SETTLEMENT[s.state].label}</AdminChip>}
                    {!s.reversed && s.grossPaise > 0 && <RefundSessionButton kind={s.kind as "booking" | "kids_booking" | "kids_enrollment"} id={s.id} maxLabel={formatINR(s.grossPaise)} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AdminSection>
      </div>

      <AdminSection title="Adjust this provider's balance" aside="Posts a new ledger entry; nothing is edited">
        <div className="p-4">
          <AdjustLedgerForm vendorId={vendor.id} />
        </div>
      </AdminSection>

      <AdminSection title="Payouts" aside={`Minimum ${formatINR(policy.payoutMinPaise)}`}>
        {payouts.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted">No payouts yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {payouts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="font-semibold tabular-nums">{formatINR(p.amountPaise)}</span>
                  <span className="text-muted">
                    {" "}
                    · {p.periodStart && p.periodEnd ? fmtPeriod(p.periodStart, p.periodEnd) : `requested ${fmtDayYear(p.requestedAt)}`}
                  </span>
                  <span className="block break-all text-xs text-muted">{[p.reference ? `UTR ${p.reference}` : null, p.upiVpa, p.failureReason, p.note].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="flex items-center gap-2">
                  {p.batchId && (
                    <Link href={`/admin/payouts/batches/${p.batchId}`} className="text-xs font-semibold text-accent underline-offset-2 hover:underline">
                      Open batch
                    </Link>
                  )}
                  <AdminChip tone={PAYOUT_STATUS[p.status]?.tone}>{PAYOUT_STATUS[p.status]?.label ?? p.status}</AdminChip>
                </span>
              </li>
            ))}
          </ul>
        )}
      </AdminSection>

      <section className="space-y-3" aria-labelledby="ledger-entries">
        <h2 id="ledger-entries" className="text-base font-semibold text-ink">
          Ledger entries <span className="font-normal text-muted">· latest {ledger.length}, never edited</span>
        </h2>
        {ledger.length === 0 ? (
          <AdminEmpty title="No ledger entries yet" hint="Entries appear when a session paid online is closed, a payout is sent, or an adjustment is posted." />
        ) : (
          <div className={adminTable.wrap}>
            <table className={adminTable.table + " min-w-[720px]"}>
              <thead className={adminTable.head}>
                <tr>
                  <th className={adminTable.th}>Posted</th>
                  <th className={adminTable.th}>Entry</th>
                  <th className={adminTable.th}>Note</th>
                  <th className={adminTable.th}>Counts from</th>
                  <th className={adminTable.th + " text-right"}>Amount</th>
                </tr>
              </thead>
              <tbody className={adminTable.body}>
                {ledger.map((e) => (
                  <tr key={e.id} className={adminTable.row}>
                    <td className={adminTable.td + " whitespace-nowrap tabular-nums text-muted"}>{fmtDayTime(e.createdAt)}</td>
                    <td className={adminTable.td}>
                      {LEDGER_TYPE[e.type] ?? e.type}
                      {e.rateBps != null ? <span className="text-muted"> · {e.rateBps / 100}%</span> : null}
                    </td>
                    <td className={adminTable.td + " max-w-[280px] break-words text-muted"}>{e.notes ?? ""}</td>
                    <td className={adminTable.td + " whitespace-nowrap tabular-nums text-muted"}>{fmtDay(e.availableAt)}</td>
                    <td className={adminTable.num + (e.amountPaise < 0 ? " text-bad" : " text-ink")}>{signed(e.amountPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminPage>
  );
}
