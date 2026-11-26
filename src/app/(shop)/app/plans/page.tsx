import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { formatINR } from "@/core/money";
import { isLate } from "@/core/cutoff";
import { addDaysIST, istDateTime, weekdayIST } from "@/core/time";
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
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Plans & bills" };

const dayNumFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric" });

// PayDuesButton is styled for a dark card; restyle it from outside so its behaviour stays untouched.
const PAY_PRIMARY = "[&>button]:min-h-11 [&>button]:rounded-control [&>button]:bg-accent [&>button]:px-4 [&>button]:text-[15px] [&>button]:font-semibold [&>button]:text-white [&>button:hover]:bg-accent/90 [&>button:focus-visible]:outline-2 [&>button:focus-visible]:outline-offset-2 [&>button:focus-visible]:outline-accent";
const PAY_SECONDARY = "[&>button]:min-h-11 [&>button]:rounded-control [&>button]:border [&>button]:border-line [&>button]:px-4 [&>button]:text-[15px] [&>button]:font-semibold [&>button:hover]:border-ink/30 [&>button:focus-visible]:outline-2 [&>button:focus-visible]:outline-offset-2 [&>button:focus-visible]:outline-accent";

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

  return (
    <div className="pb-10">
      <ScreenHeader title="Plans & bills" back="/app/account" backLabel="Back to Account" />
      {plans.length === 0 ? (
        <div className="px-4 pt-4">
          <AppEmptyState
            icon={CalendarCheck}
            title="No plans yet"
            body="Subscribe to tiffin, water or milk and manage each day here."
            action={
              <Link href="/app" className={actionClass()}>
                Find a plan
              </Link>
            }
          />
        </div>
      ) : (
        <div className="space-y-8 px-4 pt-4">
          {dues.length > 0 && (
            <Section title="Due">
              <ListGroup label="Amounts due">
                {dues.map((b, i) => (
                  <ListRow
                    key={b.vendorId}
                    title={`Due to ${b.name}`}
                    sub={formatINR(b.balancePaise)}
                    trailing={
                      <span className={i === 0 ? PAY_PRIMARY : PAY_SECONDARY}>
                        <PayDuesButton vendorId={b.vendorId} label="Pay" />
                      </span>
                    }
                  />
                ))}
              </ListGroup>
            </Section>
          )}

          <TodayPlansOffControl items={scheduledTodayItems} today={today} />

          <Section title="Your plans">
            <ul role="list" className="space-y-3">
              {plans.map((p) => {
                const days: PlanDay[] = dates.map((date) => {
                  const dateWeekday = weekdayIST(date);
                  const scheduled =
                    p.sub.days.includes(dateWeekday) && date >= p.sub.startsOn && (!p.sub.endsOn || date <= p.sub.endsOn);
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
                  <li key={p.sub.id} className="overflow-hidden rounded-card border border-line bg-surface p-4">
                    <div className="flex items-center gap-3">
                      <StoreCover cover={category(p.product.kind)} alt="" className="h-12 w-12 shrink-0 rounded-control" />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-[15px] font-semibold text-ink">{p.product.name}</h3>
                        <p className="truncate text-[13px] text-muted">
                          <Link href={`/app/store/${p.vendorSlug}`} className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                            {p.vendorName}
                          </Link>{" "}
                          · <span className="tabular-nums">{p.sub.qty} × {formatINR(p.product.pricePaise)}</span>
                        </p>
                      </div>
                    </div>
                    <div className="mt-4">
                      <PlanDays subscriptionId={p.sub.id} days={days} />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3 text-[13px] text-muted">
                      <span className="min-w-0">
                        <span className={upcoming ? "font-semibold text-warn" : "font-semibold text-good"}>{upcoming ? `Starts ${p.sub.startsOn}` : "Active"}</span>
                        {p.sub.endsOn ? ` · ends ${p.sub.endsOn}` : ""} · change by {p.product.cutoffAt}
                      </span>
                      {!p.sub.endsOn && <EndPlanButton subscriptionId={p.sub.id} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
      )}
    </div>
  );
}
