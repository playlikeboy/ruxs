import Link from "next/link";
import { formatINR } from "@/core/money";
import { getAdminPayouts, parsePayoutFilters } from "@/features/payouts/queries";
import { AdminPayoutsExport } from "@/features/payouts/components/admin-payouts-export";
import { CreateBatchForm } from "@/features/payouts/components/payout-forms";
import { MarkKidsRefundedButton, MarkPayoutPaidButton, RecordPayoutButton, RefundBookingButton, RefundOrderButton, RejectPayoutButton } from "@/features/payouts/components/payout-buttons";
import { BATCH_STATUS, PAYOUT_STATUS, SCOPE_LABEL, fmtDay, fmtPeriod } from "@/features/payouts/labels";
import { AdminChip, AdminEmpty, AdminFilterBar, AdminPage, AdminPageHeader, AdminPills, AdminSection, FilterDate, FilterSelect, adminTable } from "@/features/admin/components/admin-ui";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Payouts" };

function Kpi({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className={strong ? "rounded-card bg-ink p-4 text-white" : "rounded-card border border-line bg-surface p-4"}>
      <p className={strong ? "text-xs text-white/75" : "text-xs text-muted"}>{label}</p>
      <p className="mt-1 break-words text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className={strong ? "mt-0.5 text-xs text-white/70" : "mt-0.5 text-xs text-muted"}>{hint}</p>}
    </div>
  );
}

export default async function AdminPayoutsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parsePayoutFilters(await searchParams);
  const { balances, requests, refunds, bookingRefunds, kidsRefunds, seatRefunds, batches, policy, suggested, scope } = await getAdminPayouts(filter);
  const open = requests.filter((r) => r.payout.status === "requested");
  const oneOff = requests.filter((r) => r.payout.status !== "requested" && !r.payout.batchId);
  const sum = (pick: (b: (typeof balances)[number]["balance"]) => number) => balances.reduce((n, b) => n + pick(b.balance), 0);
  const refundCount = refunds.length + bookingRefunds.length + kidsRefunds.length + seatRefunds.length;
  const filtered = Boolean(filter.status || filter.from || filter.to || scope !== "all");
  const scopeHref = (s: string) => {
    const q = new URLSearchParams();
    if (s !== "all") q.set("scope", s);
    if (filter.status) q.set("status", filter.status);
    if (filter.from) q.set("from", filter.from);
    if (filter.to) q.set("to", filter.to);
    const qs = q.toString();
    return qs ? `/admin/payouts?${qs}` : "/admin/payouts";
  };

  return (
    <AdminPage>
      <AdminPageHeader
        title="Payouts"
        description="What RUXs owes each provider, payout batches, and refunds due to households."
        actions={
          <>
            <Link href="/admin/payouts/policy" className={buttonClass("secondary", "md")}>
              Policy
            </Link>
            <AdminPayoutsExport balances={balances} requests={requests} />
          </>
        }
      />

      <AdminPills
        label="Provider type"
        items={(["all", "classes", "sessions", "delivery"] as const).map((s) => ({ href: scopeHref(s), text: SCOPE_LABEL[s]!, active: scope === s }))}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi strong label="Available to pay now" value={formatINR(sum((b) => b.availablePaise))} hint={`Minimum payout ${formatINR(policy.payoutMinPaise)}`} />
        <Kpi label="On hold" value={formatINR(sum((b) => Math.max(0, b.onHoldPaise)))} hint={`${policy.holdDays} days after a session`} />
        <Kpi label="In open payouts" value={formatINR(sum((b) => b.reservedPaise))} />
        <Kpi label="Paid online, not delivered" value={formatINR(sum((b) => b.pendingPaise))} />
        <Kpi label="Owed to RUXs by providers" value={formatINR(sum((b) => b.owedPaise))} hint="Netted from next payouts" />
      </div>

      {(open.length > 0 || refundCount > 0) && (
        <AdminSection title="Needs action" aside={`${open.length + refundCount} open`}>
          <ul className="divide-y divide-line">
            {open.map(({ payout, vendorName, upiVpa }) => (
              <li key={payout.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    Payout request · {vendorName} · <span className="tabular-nums">{formatINR(payout.amountPaise)}</span>
                  </p>
                  <p className="break-all text-xs text-muted">
                    Send to UPI <span className="text-ink">{payout.upiVpa ?? upiVpa}</span> · requested {fmtDay(payout.requestedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <RejectPayoutButton payoutId={payout.id} />
                  <MarkPayoutPaidButton payoutId={payout.id} amountLabel={formatINR(payout.amountPaise)} to={payout.upiVpa ?? upiVpa} />
                </div>
              </li>
            ))}
            {bookingRefunds.map(({ booking, vendorName, payment }) => {
              const amount = booking.refundPaise > 0 ? Math.min(booking.refundPaise, payment.amountPaise) : payment.amountPaise;
              return (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      Refund due · session {booking.number} · {vendorName}
                    </p>
                    <p className="text-xs text-muted">
                      {booking.cancelReason ?? (booking.status === "no_show" ? "No-show, part refund" : "Refund after the session")}
                      {amount < payment.amountPaise ? ` · ${formatINR(amount)} of ${formatINR(payment.amountPaise)} paid` : ""}
                    </p>
                  </div>
                  <RefundBookingButton bookingId={booking.id} amountLabel={formatINR(amount)} />
                </li>
              );
            })}
            {kidsRefunds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    Refund due · class {r.number} · {r.vendorName}
                  </p>
                  <p className="text-xs text-muted">{r.reason ?? "Cancelled"} · return it to the family, then record it</p>
                </div>
                <MarkKidsRefundedButton kind="kids_booking" id={r.id} amountLabel={formatINR(r.refundPaise)} />
              </li>
            ))}
            {seatRefunds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    Refund due · workshop seat, {r.title} · {r.vendorName}
                  </p>
                  <p className="text-xs text-muted">{r.reason ?? "Cancelled"} · return it to the family, then record it</p>
                </div>
                <MarkKidsRefundedButton kind="kids_enrollment" id={r.id} amountLabel={formatINR(r.refundPaise)} />
              </li>
            ))}
            {refunds.map(({ order, vendorName, payment }) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    Refund due · order {order.number} · {vendorName}
                  </p>
                  <p className="text-xs capitalize text-muted">{[order.status.replaceAll("_", " "), order.cancelReason].filter(Boolean).join(" · ")}</p>
                </div>
                <RefundOrderButton orderId={order.id} amountLabel={formatINR(payment.amountPaise)} />
              </li>
            ))}
          </ul>
        </AdminSection>
      )}

      <section className="space-y-3" aria-labelledby="payout-batches">
        <h2 id="payout-batches" className="text-base font-semibold text-ink">
          Payout batches
        </h2>
        <div className="rounded-card border border-line bg-surface p-4">
          <p className="mb-3 text-sm text-muted">
            A batch drafts one payout for every provider whose balance at the end of the period reaches the minimum. Review it, approve it, send the money, then record each UTR.
          </p>
          <CreateBatchForm suggested={suggested} scope={scope} />
        </div>
        <AdminFilterBar action="/admin/payouts" hidden={{ scope: scope === "all" ? undefined : scope }} clearHref="/admin/payouts" filtered={filtered}>
          <FilterSelect
            name="status"
            label="Batch status"
            defaultValue={filter.status}
            options={[{ value: "", label: "Any status" }, ...Object.entries(BATCH_STATUS).map(([value, s]) => ({ value, label: s.label }))]}
          />
          <FilterDate name="from" label="Period from" defaultValue={filter.from} />
          <FilterDate name="to" label="Period to" defaultValue={filter.to} />
        </AdminFilterBar>
        {batches.length === 0 ? (
          <AdminEmpty title={filtered ? "No batch matches these filters" : "No payout batches yet"} hint={filtered ? "Clear the filters to see every batch." : "Create the first one above for the last closed period."} />
        ) : (
          <>
            <ul className="space-y-2 md:hidden">
              {batches.map(({ batch, lines, totalPaise, paidPaise }) => (
                <li key={batch.id}>
                  <Link href={`/admin/payouts/batches/${batch.id}`} className="block rounded-card border border-line bg-surface p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{fmtPeriod(batch.periodStart, batch.periodEnd)}</p>
                        <p className="text-xs text-muted">
                          {batch.number} · {SCOPE_LABEL[batch.scope] ?? batch.scope}
                        </p>
                      </div>
                      <AdminChip tone={BATCH_STATUS[batch.status]?.tone}>{BATCH_STATUS[batch.status]?.label ?? batch.status}</AdminChip>
                    </div>
                    <p className="mt-2 text-sm tabular-nums text-ink">
                      {formatINR(totalPaise)} <span className="text-muted">· {lines} {lines === 1 ? "payout" : "payouts"} · {formatINR(paidPaise)} paid</span>
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
            <div className={adminTable.wrap + " hidden md:block"}>
              <table className={adminTable.table}>
                <thead className={adminTable.head}>
                  <tr>
                    <th className={adminTable.th}>Period</th>
                    <th className={adminTable.th}>Batch</th>
                    <th className={adminTable.th}>Providers</th>
                    <th className={adminTable.th + " text-right"}>Payouts</th>
                    <th className={adminTable.th + " text-right"}>Total</th>
                    <th className={adminTable.th + " text-right"}>Paid</th>
                    <th className={adminTable.th}>Status</th>
                  </tr>
                </thead>
                <tbody className={adminTable.body}>
                  {batches.map(({ batch, lines, totalPaise, paidPaise }) => (
                    <tr key={batch.id} className={adminTable.row}>
                      <td className={adminTable.td}>
                        <Link href={`/admin/payouts/batches/${batch.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                          {fmtPeriod(batch.periodStart, batch.periodEnd)}
                        </Link>
                      </td>
                      <td className={adminTable.td + " text-muted"}>{batch.number}</td>
                      <td className={adminTable.td}>{SCOPE_LABEL[batch.scope] ?? batch.scope}</td>
                      <td className={adminTable.num}>{lines}</td>
                      <td className={adminTable.num + " font-semibold"}>{formatINR(totalPaise)}</td>
                      <td className={adminTable.num}>{formatINR(paidPaise)}</td>
                      <td className={adminTable.td}>
                        <AdminChip tone={BATCH_STATUS[batch.status]?.tone}>{BATCH_STATUS[batch.status]?.label ?? batch.status}</AdminChip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="payout-balances">
        <h2 id="payout-balances" className="text-base font-semibold text-ink">
          Provider balances <span className="font-normal text-muted">· {SCOPE_LABEL[scope]}</span>
        </h2>
        {balances.length === 0 ? (
          <AdminEmpty title="No providers of this type" />
        ) : (
          <>
            <ul className="space-y-2 md:hidden">
              {balances.map(({ vendor, balance }) => (
                <li key={vendor.id} className="rounded-card border border-line bg-surface p-4 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/admin/payouts/providers/${vendor.id}`} className="font-semibold underline-offset-2 hover:underline">
                      {vendor.name}
                    </Link>
                    <span className="font-bold tabular-nums">{formatINR(balance.availablePaise)}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    On hold {formatINR(Math.max(0, balance.onHoldPaise))} · in payout {formatINR(balance.reservedPaise)} · paid out {formatINR(balance.paidOutPaise)}
                    {balance.owedPaise > 0 ? ` · owes RUXs ${formatINR(balance.owedPaise)}` : ""}
                  </p>
                  {balance.availablePaise >= policy.payoutMinPaise && balance.reservedPaise === 0 && (
                    <div className="mt-3">
                      <RecordPayoutButton vendorId={vendor.id} amountLabel={formatINR(balance.availablePaise)} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div className={adminTable.wrap + " hidden md:block"}>
              <table className={adminTable.table + " min-w-[860px]"}>
                <thead className={adminTable.head}>
                  <tr>
                    <th className={adminTable.th}>Provider</th>
                    <th className={adminTable.th + " text-right"}>Earned</th>
                    <th className={adminTable.th + " text-right"}>RUXs fee</th>
                    <th className={adminTable.th + " text-right"}>On hold</th>
                    <th className={adminTable.th + " text-right"}>In payout</th>
                    <th className={adminTable.th + " text-right"}>Paid out</th>
                    <th className={adminTable.th + " text-right"}>Available</th>
                    <th className={adminTable.th}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className={adminTable.body}>
                  {balances.map(({ vendor, balance }) => (
                    <tr key={vendor.id} className={adminTable.row}>
                      <td className={adminTable.td}>
                        <Link href={`/admin/payouts/providers/${vendor.id}`} className="font-medium underline-offset-2 hover:underline">
                          {vendor.name}
                        </Link>
                        <p className="break-all text-xs text-muted">
                          {vendor.upiVpa || "No UPI ID"} · fee {vendor.commissionBps / 100}%
                        </p>
                      </td>
                      <td className={adminTable.num}>{formatINR(balance.earnedPaise)}</td>
                      <td className={adminTable.num}>{formatINR(balance.commissionPaise)}</td>
                      <td className={adminTable.num}>{formatINR(Math.max(0, balance.onHoldPaise))}</td>
                      <td className={adminTable.num}>{formatINR(balance.reservedPaise)}</td>
                      <td className={adminTable.num}>{formatINR(balance.paidOutPaise)}</td>
                      <td className={adminTable.num + " font-bold"}>
                        {balance.owedPaise > 0 ? <span className="text-bad">− {formatINR(balance.owedPaise)}</span> : formatINR(balance.availablePaise)}
                      </td>
                      <td className={adminTable.td + " text-right"}>
                        {balance.availablePaise >= policy.payoutMinPaise && balance.reservedPaise === 0 && <RecordPayoutButton vendorId={vendor.id} amountLabel={formatINR(balance.availablePaise)} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {oneOff.length > 0 && (
        <AdminSection title="Payouts outside a batch" aside="Latest first">
          <ul className="divide-y divide-line text-sm">
            {oneOff.map(({ payout, vendorName }) => (
              <li key={payout.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <Link href={`/admin/payouts/providers/${payout.vendorId}`} className="font-medium underline-offset-2 hover:underline">
                    {vendorName}
                  </Link>{" "}
                  · <span className="tabular-nums">{formatINR(payout.amountPaise)}</span>
                  <span className="block break-all text-xs text-muted">
                    {[payout.reference ? `Ref ${payout.reference}` : null, payout.processedAt ? fmtDay(payout.processedAt) : null, payout.note].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <AdminChip tone={PAYOUT_STATUS[payout.status]?.tone}>{PAYOUT_STATUS[payout.status]?.label ?? payout.status}</AdminChip>
              </li>
            ))}
          </ul>
        </AdminSection>
      )}
    </AdminPage>
  );
}
