import Link from "next/link";
import { CalendarCheck, Compass, ReceiptText } from "lucide-react";
import { formatINR } from "@/core/money";
import { isLate } from "@/core/cutoff";
import { addDaysIST, dayLabelIST, istDateTime, weekdayIST } from "@/core/time";
import { getMyPlans } from "@/features/consumer/queries";
import { getCategoryMap } from "@/features/platform/queries";
import { PayDuesButton } from "@/features/payments/components/pay-buttons";
import { StoreCover } from "@/features/consumer/components/store-cover";
import { EndPlanButton, PlanDays, type PlanDay } from "@/features/consumer/components/plan-days";
import { TodayPlansOffControl, type ScheduledTodayPlan } from "@/features/consumer/components/today-plans-off-control";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ActivityScreen } from "@/components/app-ui/screen";
import { Pill } from "@/components/app-ui/pill";
import { AppButtonLink } from "@/components/app-ui/button";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { clockLabel } from "@/lib/clock";

export const metadata = { title: "Plans and bills" };

const dayNumFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric" });


export default async function PlansPage() {
  const now = new Date();
  const [{ today, plans }, category] = await Promise.all([getMyPlans(), getCategoryMap()]);
  const dates = Array.from({ length: 7 }, (_, i) => addDaysIST(today, i));
  const weekday = weekdayIST(today);

  const scheduledTodayItems: ScheduledTodayPlan[] = plans
    .filter((p) => p.sub.days.includes(weekday) && p.sub.startsOn <= today && (!p.sub.endsOn || p.sub.endsOn >= today))
    .map((p) => {
      const change = p.changes.find((c) => c.serviceDate === today);
      return {
        subscriptionId: p.sub.id,
        productName: p.product.name,
        vendorName: p.vendorName,
        kind: p.product.kind,
        qty: change?.kind === "extra" ? p.sub.qty + change.qty : change?.kind === "qty" ? change.qty : p.sub.qty,
        unit: p.product.assetName ?? "unit",
        cutoffAt: p.product.cutoffAt,
        skipped: change?.kind === "skip",
        locked: isLate(now, today, p.product.cutoffAt),
      };
    });

  // One "pay balance" button per store, not per plan.
  const balances = new Map<string, { vendorId: string; name: string; balancePaise: number }>();
  for (const p of plans) balances.set(p.vendorId, { vendorId: p.vendorId, name: p.vendorName, balancePaise: p.balancePaise });
  const dues = Array.from(balances.values()).filter((b) => b.balancePaise > 0);

  const totalDuePaise = dues.reduce((sum, b) => sum + b.balancePaise, 0);
  const header = <ScreenHeader title="Plans and bills" back="/app/account" backLabel="Back to Account" />;

  if (plans.length === 0) {
    return (
      <ActivityScreen header={header}>
        <AppEmptyState
          icon={CalendarCheck}
          title="No plans yet"
          body="Subscribe to tiffin, water or milk, then skip any day from here."
          action={
            <AppButtonLink href="/app" icon={Compass}>
              Find a plan
            </AppButtonLink>
          }
        />
      </ActivityScreen>
    );
  }

  return (
    <ActivityScreen
      header={header}
      footer={
        dues.length === 1 ? (
          <StickyActionBar>
            <ActionSummary caption={`Due to ${dues[0]!.name}`} value={formatINR(dues[0]!.balancePaise)} />
            <div className="shrink-0">
              <PayDuesButton vendorId={dues[0]!.vendorId} label="Pay bill" size="md" />
            </div>
          </StickyActionBar>
        ) : undefined
      }
    >
      <TodayPlansOffControl items={scheduledTodayItems} today={today} />

      <Section title="Your plans" lead="Tap a day to skip it or turn it back on">
        <ul role="list" className="space-y-3">
          {plans.map((p) => {
            const days: PlanDay[] = dates.map((date) => {
              const dateWeekday = weekdayIST(date);
              const scheduled = p.sub.days.includes(dateWeekday) && date >= p.sub.startsOn && (!p.sub.endsOn || date <= p.sub.endsOn);
              const change = p.changes.find((c) => c.serviceDate === date);
              return {
                date,
                weekday: dateWeekday.slice(0, 3),
                dayNum: dayNumFmt.format(istDateTime(date, "12:00")),
                scheduled,
                skipped: change?.kind === "skip",
                locked: isLate(now, date, p.product.cutoffAt) && (p.product.lateRule === "locked" || change?.kind === "skip"),
              };
            });
            const upcoming = p.sub.startsOn > today;
            return (
              <li key={p.sub.id} className="space-y-4 rounded-ui-card border border-line bg-surface p-4">
                <div className="flex items-center gap-3">
                  <StoreCover cover={category(p.product.kind)} alt="" className="h-14 w-14 shrink-0 rounded-ui-control" />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-ui-body font-semibold text-ink">{p.product.name}</h3>
                    <p className="truncate text-ui-caption text-muted">
                      <Link
                        href={`/app/store/${p.vendorSlug}`}
                        className="rounded-sm underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {p.vendorName}
                      </Link>{" "}
                      · <span className="tabular-nums">{p.sub.qty} × {formatINR(p.product.pricePaise)}</span>
                    </p>
                  </div>
                </div>
                <PlanDays subscriptionId={p.sub.id} days={days} />
                <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <Pill tone={upcoming ? "info" : "good"} className="shrink-0">
                      {upcoming ? `Starts ${dayLabelIST(p.sub.startsOn).replace(/^(Today|Tomorrow)$/, (w) => w.toLowerCase())}` : "Active"}
                    </Pill>
                    <span className="min-w-0 text-ui-caption text-muted">
                      {p.sub.endsOn ? `Ends ${dayLabelIST(p.sub.endsOn)} · ` : ""}change by {clockLabel(p.product.cutoffAt)}
                    </span>
                  </span>
                  {!p.sub.endsOn && <EndPlanButton subscriptionId={p.sub.id} />}
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Bills" lead={dues.length > 0 ? `${formatINR(totalDuePaise)} due in total` : undefined}>
        <ListGroup label="Bills by store">
          {Array.from(balances.values()).map((b) => (
            <ListRow
              key={b.vendorId}
              icon={ReceiptText}
              title={b.name}
              status={b.balancePaise > 0 ? <Pill tone="warn">Due</Pill> : <Pill tone="good">Paid up</Pill>}
              sub={b.balancePaise > 0 ? formatINR(b.balancePaise) : b.balancePaise < 0 ? `${formatINR(-b.balancePaise)} credit` : undefined}
              trailing={
                b.balancePaise > 0 && dues.length > 1 ? <PayDuesButton vendorId={b.vendorId} label="Pay" variant={b.vendorId === dues[0]!.vendorId ? "primary" : "secondary"} /> : undefined
              }
            />
          ))}
        </ListGroup>
      </Section>
    </ActivityScreen>
  );
}
