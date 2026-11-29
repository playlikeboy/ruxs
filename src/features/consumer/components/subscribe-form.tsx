"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/components/ui/cn";
import { AppButton } from "@/components/app-ui/button";
import { AppField, AppInput } from "@/components/app-ui/field";
import { SummaryList } from "@/components/app-ui/fact-list";
import { QuantityStepper } from "@/components/app-ui/quantity-stepper";
import { Section } from "@/components/app-ui/section";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { formatINR } from "@/core/money";
import { WEEKDAYS } from "@/config/service-kinds";
import { subscribe } from "@/features/consumer/actions";

const DAY_LABEL: Record<string, string> = { mon: "M", tue: "T", wed: "W", thu: "T", fri: "F", sat: "S", sun: "S" };
const DAY_NAME: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

const PRESETS: { label: string; days: string[] }[] = [
  { label: "Every day", days: [...WEEKDAYS] },
  { label: "Mon–Sat", days: ["mon", "tue", "wed", "thu", "fri", "sat"] },
  { label: "Weekdays", days: ["mon", "tue", "wed", "thu", "fri"] },
  { label: "Alternate days", days: ["mon", "wed", "fri"] },
  { label: "Weekends", days: ["sat", "sun"] },
];

const chip = (on: boolean) =>
  cn(
    "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-ui-body font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    on ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink/25"
  );

/**
 * The plan checkout steps after "What": how many, which days, from when, where
 * (passed in by the page), the weekly summary, and the one "Start plan" button.
 */
export function SubscribeForm({
  productId,
  pricePaise,
  depositPaise,
  assetName,
  minStart,
  hasAddress,
  unit,
  where,
}: {
  productId: string;
  pricePaise: number;
  depositPaise: number;
  assetName: string | null;
  minStart: string;
  hasAddress: boolean;
  /** What one unit is called, e.g. "can" for water, "tiffin" for meals. */
  unit: string;
  /** The "Where" step (the delivery address row), rendered between When and the summary. */
  where?: ReactNode;
}) {
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [days, setDays] = useState<string[]>(["mon", "tue", "wed", "thu", "fri", "sat"]);
  const [startsOn, setStartsOn] = useState(minStart);
  const [pending, startTransition] = useTransition();

  const perDelivery = pricePaise * qty;
  const weekly = perDelivery * days.length;
  const deposit = depositPaise > 0 && assetName ? depositPaise * qty : 0;

  function toggle(day: string) {
    setDays((d) => (d.includes(day) ? d.filter((x) => x !== day) : WEEKDAYS.filter((w) => d.includes(w) || w === day)));
  }

  function submit() {
    if (!hasAddress) {
      router.push(`/app/account?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    startTransition(async () => {
      const res = await subscribe({ productId, qty, days, startsOn });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Your plan is set");
      router.push("/app/plans");
    });
  }

  return (
    <>
      <Section title="How many each delivery">
        <div className="flex min-h-14 items-center justify-between gap-3 rounded-ui-card border border-line bg-surface py-2 pl-4 pr-2">
          <p className="min-w-0 text-ui-body text-ink">
            <span className="font-semibold capitalize">{unit}s</span>
            <span className="block text-ui-caption text-muted tabular-nums">{formatINR(pricePaise)} each</span>
          </p>
          <QuantityStepper value={qty} onChange={setQty} min={1} max={10} removable={false} label={`${unit}s per delivery`} />
        </div>
      </Section>

      <Section title="Which days">
        <div className="space-y-4">
          <div role="group" aria-label="Quick picks" className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => setDays(p.days)} aria-pressed={p.days.join() === days.join()} className={chip(p.days.join() === days.join())}>
                {p.label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Delivery days" className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => toggle(d)}
                aria-pressed={days.includes(d)}
                aria-label={DAY_NAME[d]}
                className={cn(
                  "flex aspect-square min-h-11 items-center justify-center rounded-full border text-ui-body font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  days.includes(d) ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink/25"
                )}
              >
                {DAY_LABEL[d]}
              </button>
            ))}
          </div>
          {days.length === 0 && <p className="text-ui-caption font-medium text-bad">Pick at least one day.</p>}
        </div>
      </Section>

      <Section title="Start from">
        <AppField label="First delivery" htmlFor="plan-start">
          <AppInput id="plan-start" type="date" min={minStart} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </AppField>
      </Section>

      {where}

      <Section title="Summary">
        <SummaryList
          lines={[{ label: `${qty} × ${formatINR(pricePaise)} per delivery`, paise: perDelivery }]}
          totalLabel={`Per week · ${days.length} ${days.length === 1 ? "day" : "days"}`}
          totalPaise={weekly}
          note={
            "No upfront payment. Billed monthly for what's delivered." +
            (deposit > 0 ? ` A refundable ${assetName} deposit of ${formatINR(deposit)} is added once.` : "")
          }
        />
      </Section>

      <StickyActionBar>
        <ActionSummary caption="Per week" value={formatINR(weekly)} />
        <AppButton pending={pending} disabled={days.length === 0} onClick={submit}>
          {hasAddress ? "Start plan" : "Add address"}
        </AppButton>
      </StickyActionBar>
    </>
  );
}
