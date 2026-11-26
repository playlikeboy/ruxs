"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, CalendarX2, Lock } from "lucide-react";
import { AppIcon } from "@/components/ui/app-icon";
import { setMyDay, skipAllToday } from "@/features/consumer/actions";

export interface ScheduledTodayPlan {
  subscriptionId: string;
  productName: string;
  vendorName: string;
  kind: string;
  qty: number;
  unit: string;
  cutoffAt: string;
  skipped: boolean;
  locked: boolean;
}

export function TodayPlansOffControl({
  items,
  today,
}: {
  items: ScheduledTodayPlan[];
  today: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2 text-[15px] text-muted">
        <CalendarCheck className="h-4 w-4 shrink-0 text-good" aria-hidden="true" />
        No deliveries today.
      </p>
    );
  }

  const openItems = items.filter((i) => !i.locked);
  const receivingCount = items.filter((i) => !i.skipped).length;
  const allSkipped = receivingCount === 0;

  const handleToggleSingle = (item: ScheduledTodayPlan) => {
    if (item.locked) {
      toast.error(`The cutoff time (${item.cutoffAt}) has passed for today`);
      return;
    }

    setBusyId(item.subscriptionId);
    startTransition(async () => {
      const res = await setMyDay({
        subscriptionId: item.subscriptionId,
        serviceDate: today,
        kind: item.skipped ? "deliver" : "skip",
      });
      setBusyId(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        item.skipped
          ? `${item.productName} is back on for today`
          : `Skipped today. ${item.vendorName} has been told.`
      );
      router.refresh();
    });
  };

  const handleSkipAll = () => {
    if (openItems.length === 0) {
      toast.error("All cutoffs for today have already passed");
      return;
    }

    if (!window.confirm("Skip all remaining deliveries for today? Each vendor is told immediately.")) {
      return;
    }

    startTransition(async () => {
      const res = await skipAllToday();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.skipped
          ? `Skipped ${res.skipped} for today. Stores have been told.` + (res.locked ? ` ${res.locked} already past cutoff.` : "")
          : "Nothing left to skip today"
      );
      router.refresh();
    });
  };

  return (
    <section aria-labelledby="today-deliveries" className="space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="today-deliveries" className="text-[17px] font-semibold leading-tight text-ink">Today</h2>
          <p className="text-[13px] text-muted" aria-live="polite">
            {allSkipped ? "You're off today." : `${receivingCount} of ${items.length} coming`}
          </p>
        </div>
        {openItems.length > 1 && !allSkipped && (
          <button
            type="button"
            disabled={pending}
            onClick={handleSkipAll}
            className="-mr-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control px-2 text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <CalendarX2 className="h-4 w-4" aria-hidden="true" /> Skip all
          </button>
        )}
      </div>

      <ul role="list" className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {items.map((item) => {
          const isBusy = busyId === item.subscriptionId;
          return (
            <li key={item.subscriptionId} className="flex min-h-14 items-center gap-3 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-app-canvas text-ink" aria-hidden="true">
                <AppIcon name={item.kind} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold leading-snug text-ink">{item.productName}</span>
                <span className="block truncate text-[13px] leading-snug text-muted">
                  {item.skipped ? <span className="font-semibold text-bad">Off today</span> : `${item.qty} ${item.unit}`} · change by {item.cutoffAt}
                </span>
              </span>
              {item.locked ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-muted">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" /> {item.skipped ? "Off" : "Coming"}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={pending || isBusy}
                  onClick={() => handleToggleSingle(item)}
                  aria-label={item.skipped ? `${item.productName} is off today. Resume delivery` : `${item.productName} is coming today. Skip today`}
                  className={
                    "inline-flex min-h-11 shrink-0 items-center rounded-control border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 " +
                    (item.skipped ? "border-line bg-surface text-accent hover:border-ink/30" : "border-line bg-surface text-bad hover:border-bad/40")
                  }
                >
                  {item.skipped ? "Resume" : "Skip"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
