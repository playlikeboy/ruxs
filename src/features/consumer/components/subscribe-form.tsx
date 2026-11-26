"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { formatINR } from "@/core/money";
import { WEEKDAYS } from "@/config/service-kinds";
import { subscribe } from "@/features/consumer/actions";
import { StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { actionClass } from "@/components/app-ui/tone";

const DAY_LABEL: Record<string, string> = { mon: "M", tue: "T", wed: "W", thu: "T", fri: "F", sat: "S", sun: "S" };
const DAY_NAME: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const ROUND_BUTTON = "flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink transition-colors hover:bg-app-canvas disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function SubscribeForm({
  productId,
  pricePaise,
  depositPaise,
  assetName,
  minStart,
  hasAddress,
  unit,
}: {
  productId: string;
  pricePaise: number;
  depositPaise: number;
  assetName: string | null;
  minStart: string;
  hasAddress: boolean;
  /** What one unit is called, e.g. "can" for water, "tiffin" for meals. */
  unit: string;
}) {
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [days, setDays] = useState<string[]>(["mon", "tue", "wed", "thu", "fri", "sat"]);
  const [startsOn, setStartsOn] = useState(minStart);
  const [pending, startTransition] = useTransition();

  const weekly = pricePaise * qty * days.length;
  const presets: { label: string; days: string[] }[] = [
    { label: "Every day", days: [...WEEKDAYS] },
    { label: "Mon–Sat", days: ["mon", "tue", "wed", "thu", "fri", "sat"] },
    { label: "Weekdays", days: ["mon", "tue", "wed", "thu", "fri"] },
    { label: "Alternate days", days: ["mon", "wed", "fri"] },
    { label: "Weekends", days: ["sat", "sun"] },
  ];

  function toggle(day: string) {
    setDays((d) => (d.includes(day) ? d.filter((x) => x !== day) : WEEKDAYS.filter((w) => d.includes(w) || w === day)));
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-[15px] font-semibold text-ink">How many {unit}s each delivery?</h2>
        <div className="mt-3 flex items-center gap-4">
          <button type="button" aria-label={`Fewer ${unit}s`} onClick={() => setQty((q) => Math.max(1, q - 1))} className={ROUND_BUTTON} disabled={qty <= 1}>
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="w-8 text-center text-2xl font-semibold tabular-nums" aria-live="polite">{qty}</span>
          <button type="button" aria-label={`More ${unit}s`} onClick={() => setQty((q) => Math.min(10, q + 1))} className={ROUND_BUTTON} disabled={qty >= 10}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-[15px] font-semibold text-ink">Which days?</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map((p) => (
            <button key={p.label} type="button" onClick={() => setDays(p.days)} aria-pressed={p.days.join() === days.join()} className={"min-h-11 rounded-full border px-4 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + (p.days.join() === days.join() ? "border-ink bg-ink text-white" : "border-line text-ink hover:border-ink/30")}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => toggle(d)}
              aria-pressed={days.includes(d)}
              aria-label={DAY_NAME[d]}
              className={"flex aspect-square min-h-11 items-center justify-center rounded-full text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + (days.includes(d) ? "bg-ink text-white" : "bg-app-canvas text-ink hover:bg-line")}
            >
              {DAY_LABEL[d]}
            </button>
          ))}
        </div>
      </section>

      <section>
        <label className="block">
          <span className="text-[15px] font-semibold text-ink">Start from</span>
          <input type="date" min={minStart} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className="mt-2 h-12 w-full rounded-control border border-line bg-surface px-3.5 text-base text-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
        </label>
      </section>

      <section aria-label="Plan summary" className="rounded-card border border-line bg-surface p-4 text-[15px]">
        <div className="flex justify-between gap-3 text-muted">
          <span className="tabular-nums">
            {formatINR(pricePaise)} × {qty} × {days.length} days
          </span>
          <span className="font-semibold text-ink tabular-nums">{formatINR(weekly)}/week</span>
        </div>
        {depositPaise > 0 && assetName && (
          <div className="mt-2 flex justify-between gap-3 text-muted">
            <span>Refundable {assetName} deposit (one time)</span>
            <span className="tabular-nums">{formatINR(depositPaise * qty)}</span>
          </div>
        )}
        <p className="mt-3 text-[13px] leading-snug text-muted">No upfront payment. Billed monthly for what&apos;s delivered.</p>
      </section>

      <StickyActionBar>
        <button
          type="button"
          disabled={pending || days.length === 0}
          onClick={() => {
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
          }}
          className={actionClass("daily", "primary", "w-full")}
        >
          {pending ? "Starting…" : hasAddress ? "Start subscription" : "Add address to subscribe"}
        </button>
      </StickyActionBar>
    </div>
  );
}
