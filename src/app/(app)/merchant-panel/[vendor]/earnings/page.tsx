import { requireVendorModule } from "@/lib/auth/session";
import { ExportCsvLink } from "@/components/ui/export-csv-link";
import { formatINR } from "@/core/money";
import { todayIST } from "@/core/time";
import { getVendorEarnings } from "@/features/payouts/queries";
import { RequestWithdrawalButton } from "@/features/payouts/components/payout-buttons";
import { CYCLE_LABEL, PAYOUT_STATUS, SETTLEMENT, fmtDay, fmtDayYear, fmtMonth, fmtPeriod, recentMonths } from "@/features/payouts/labels";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";

export const metadata = { title: "Earnings" };

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-white/75">{label}</dt>
      <dd className="mt-0.5 break-words text-base font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-[11px] leading-4 text-white/70">{hint}</dd>}
    </div>
  );
}

function StatementLine({ label, value, strong, hint }: { label: string; value: string; strong?: boolean; hint?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm ${strong ? "font-semibold text-ink" : "text-ink"}`}>
      <dt className="min-w-0">
        {label}
        {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
      </dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}

const signed = (paise: number) => (paise < 0 ? `− ${formatINR(-paise)}` : formatINR(paise));

export default async function EarningsPage({ params, searchParams }: { params: Promise<{ vendor: string }>; searchParams: Promise<{ month?: string }> }) {
  const { vendor: slug } = await params;
  const { month: monthParam } = await searchParams;
  await requireVendorModule(slug, "earnings", ["owner", "staff"]);
  const { access, balance, policy, sessions, recent, payouts, statement, month, openPayout, hasSessions } = await getVendorEarnings(slug, monthParam);
  const owner = access.role === "owner";
  const canRequest = owner && !openPayout && balance.availablePaise >= Math.max(100, policy.payoutMinPaise);
  const openStatus = openPayout ? PAYOUT_STATUS[openPayout.status] : null;
  const totals = statement.totals;

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Earnings"
        description="What RUXs collected online for you, what is on hold, and every payout."
        // Money files are for the owner only; the export route refuses everyone else.
        action={
          owner ? (
            <div className="flex flex-wrap items-center gap-2">
              <ExportCsvLink href={`/merchant-panel/${slug}/export/payments`} label="Export payments" />
              <ExportCsvLink href={`/merchant-panel/${slug}/export/payouts`} label="Export withdrawals" count={payouts.length} />
            </div>
          ) : undefined
        }
      />

      <section aria-labelledby="earnings-available" className="rounded-card bg-ink p-5 text-white lg:max-w-3xl">
        <h2 id="earnings-available" className="text-sm text-white/75">
          Available for payout
        </h2>
        <p className="mt-1 break-words text-4xl font-bold tabular-nums">{formatINR(balance.availablePaise)}</p>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Stat label="On hold" value={formatINR(Math.max(0, balance.onHoldPaise))} hint={`${policy.holdDays} days after each session`} />
          <Stat label="In payout" value={formatINR(balance.reservedPaise)} hint={openStatus ? openStatus.provider : "None in progress"} />
          <Stat label="Not delivered yet" value={formatINR(balance.pendingPaise)} hint="Paid online, still to happen" />
          <Stat label="Paid out so far" value={formatINR(balance.paidOutPaise)} />
        </dl>
        {balance.owedPaise > 0 && (
          <p className="mt-4 rounded-control bg-white/10 px-3 py-2 text-sm">
            {formatINR(balance.owedPaise)} is owed to RUXs (a refund or fee after your last payout). It is deducted from your next earnings before anything is paid out.
          </p>
        )}
        <div className="mt-4 space-y-2">
          {openPayout && openStatus ? (
            <p className="rounded-control bg-white/10 px-3 py-2 text-sm">
              Payout of <span className="font-semibold tabular-nums">{formatINR(openPayout.amountPaise)}</span>: {openStatus.provider.toLowerCase()}
              {openPayout.upiVpa ? `, to ${openPayout.upiVpa}` : ""}. It shows as paid here once RUXs records the transfer.
            </p>
          ) : !owner ? (
            <p className="text-xs text-white/75">Only the owner can request a payout.</p>
          ) : canRequest ? (
            <RequestWithdrawalButton slug={slug} label={`Request payout of ${formatINR(balance.availablePaise)}`} upiVpa={access.vendor.upiVpa} />
          ) : balance.availablePaise > 0 ? (
            <p className="text-xs text-white/80">Below the {formatINR(policy.payoutMinPaise)} minimum payout. It carries forward.</p>
          ) : null}
          <p className="text-xs leading-5 text-white/75">
            RUXs sends payouts {CYCLE_LABEL[policy.payoutCycle] ?? "regularly"} to {access.vendor.upiVpa || "the UPI ID in your Settings"}. Minimum {formatINR(policy.payoutMinPaise)}. Your RUXs fee is{" "}
            {access.vendor.commissionBps / 100}%.
          </p>
        </div>
      </section>

      {hasSessions && (
        <section aria-labelledby="earnings-sessions" className="space-y-2">
          <h2 id="earnings-sessions" className="text-sm font-semibold text-muted">
            Classes and sessions paid online
          </h2>
          {sessions.length === 0 ? (
            <EmptyState title="No online-paid sessions yet" description="When a family pays online and you mark the session attended, the earning shows here with its payout status. Cash collected at the session stays with you and is not listed." icon="bill" />
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {sessions.map((s) => {
                const state = SETTLEMENT[s.state];
                return (
                  <li key={`${s.kind}:${s.id}`} className="flex items-start justify-between gap-x-3 p-4 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{s.title}</p>
                      <p className="text-xs text-muted">
                        {[s.who, s.when ? fmtDay(s.when) : null, s.number].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1 text-xs tabular-nums text-muted">
                        {formatINR(s.grossPaise)} charged
                        {s.commissionPaise + s.feePaise > 0 ? ` − ${formatINR(s.commissionPaise + s.feePaise)} RUXs fee` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-bold tabular-nums text-ink">{signed(s.netPaise)}</span>
                      {s.reversed ? (
                        <Badge tone="bad">Refunded{s.grossPaise > 0 ? " in part" : ""}</Badge>
                      ) : (
                        <Badge tone={state.tone}>{s.state === "on_hold" ? `On hold until ${fmtDay(s.availableAt)}` : state.label}</Badge>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="earnings-payouts" className="space-y-2">
          <h2 id="earnings-payouts" className="text-sm font-semibold text-muted">
            Payouts
          </h2>
          {payouts.length === 0 ? (
            <p className="rounded-card border border-line bg-surface p-4 text-sm text-muted">No payouts yet. The first one is sent once your available balance reaches {formatINR(policy.payoutMinPaise)}.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {payouts.map((p) => {
                const status = PAYOUT_STATUS[p.status] ?? { provider: p.status, tone: "neutral" as const };
                return (
                  <li key={p.id} className="flex items-start justify-between gap-3 p-4 text-sm">
                    <div className="min-w-0">
                      <p className="font-bold tabular-nums text-ink">{formatINR(p.amountPaise)}</p>
                      <p className="text-xs text-muted">
                        {p.periodStart && p.periodEnd ? `For ${fmtPeriod(p.periodStart, p.periodEnd)}` : `Requested ${fmtDayYear(p.requestedAt)}`}
                        {p.status === "paid" && p.processedAt ? ` · paid ${fmtDay(p.processedAt)}` : ""}
                      </p>
                      {(p.reference || p.failureReason || p.note) && (
                        <p className="break-words text-xs text-muted">{[p.reference ? `Ref ${p.reference}` : null, p.failureReason, p.note].filter(Boolean).join(" · ")}</p>
                      )}
                    </div>
                    <Badge tone={status.tone} className="shrink-0">
                      {status.provider}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="earnings-statement" className="space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="earnings-statement" className="text-sm font-semibold text-muted">
              Statement for {fmtMonth(month.month)}
            </h2>
            <form className="flex items-end gap-2">
              <label className="block">
                <span className="sr-only">Statement month</span>
                <select name="month" defaultValue={month.month} className={inputClass + " h-11 py-0"}>
                  {recentMonths(todayIST()).map((m) => (
                    <option key={m} value={m}>
                      {fmtMonth(m)}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className={buttonClass("secondary", "md")}>
                Show
              </button>
            </form>
          </div>
          <dl className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            <StatementLine label="Balance at the start" value={signed(statement.openingPaise)} />
            <StatementLine label="Sessions paid online" hint={`${totals.sessions} ${totals.sessions === 1 ? "session" : "sessions"}`} value={signed(totals.grossPaise)} />
            <StatementLine label="RUXs fee on sessions" value={signed(0 - totals.commissionPaise - totals.feePaise)} />
            {statement.collectionsPaise !== 0 && <StatementLine label="Orders and bills paid online" hint="After the RUXs fee" value={signed(statement.collectionsPaise)} />}
            {totals.adjustmentsPaise !== 0 && <StatementLine label="Adjustments" value={signed(totals.adjustmentsPaise)} />}
            <StatementLine label="Paid out" value={signed(0 - totals.paidPaise)} />
            <StatementLine label="Balance at the end" value={signed(statement.closingPaise)} strong />
          </dl>
          {statement.adjustmentLines.length > 0 && (
            <ul className="space-y-1 text-xs text-muted">
              {statement.adjustmentLines.map((a, i) => (
                <li key={i}>
                  {fmtDay(a.at)} · adjustment {signed(a.amountPaise)}
                  {a.note ? ` · ${a.note}` : ""}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs leading-5 text-muted">The end balance includes money still on hold or in a payout.</p>
        </section>
      </div>

      {(recent.length > 0 || !hasSessions) && (
        <section aria-labelledby="earnings-orders" className="space-y-2">
          <h2 id="earnings-orders" className="text-sm font-semibold text-muted">
            Order and bill payments
          </h2>
          {recent.length === 0 ? (
            <EmptyState title="No online payments yet" description="When households pay online for orders or monthly bills, the money shows here." icon="bill" />
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {recent.map(({ payment, customerName, orderNumber, orderStatus }) => (
                <li key={payment.id} className="flex items-center justify-between gap-3 p-4 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{customerName}</p>
                    <p className="text-xs text-muted">
                      {payment.purpose === "dues" ? "Bill payment" : `Order ${orderNumber ?? ""} · ${orderStatus?.replaceAll("_", " ") ?? ""}`}
                      {payment.paidAt ? ` · ${fmtDayYear(payment.paidAt)}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold tabular-nums text-ink">{formatINR(payment.amountPaise)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
