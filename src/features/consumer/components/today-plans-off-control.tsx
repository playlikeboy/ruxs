"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, CalendarX2, Clock, Lock } from "lucide-react";
import { AppButton } from "@/components/app-ui/button";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Notice } from "@/components/app-ui/notice";
import { Pill } from "@/components/app-ui/pill";
import { Section } from "@/components/app-ui/section";
import { actionClass } from "@/components/app-ui/tone";
import { AppIcon } from "@/components/ui/app-icon";
import { setMyDay, skipAllToday } from "@/features/consumer/actions";
import { clockLabel } from "@/lib/clock";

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
      <Section title="Today">
        <ListGroup label="Today">
          <ListRow icon={CalendarCheck} title="No deliveries today" sub="Your plans resume on their next day" />
        </ListGroup>
      </Section>
    );
  }

  const openItems = items.filter((i) => !i.locked);
  const receivingCount = items.filter((i) => !i.skipped).length;
  const allSkipped = receivingCount === 0;

  const handleToggleSingle = (item: ScheduledTodayPlan) => {
    if (item.locked) {
      toast.error(`The cutoff time (${clockLabel(item.cutoffAt)}) has passed for today`);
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
          : res.isLate
            ? `Skipped today. It was after the cutoff, so ${item.vendorName} may still charge for it.`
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

    if (!window.confirm("Skip all remaining deliveries for today? Each store is told right away.")) {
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

  const allLocked = openItems.length === 0;
  const cutoffs = Array.from(new Set(items.map((i) => i.cutoffAt))).sort();

  return (
    <section aria-labelledby="today-deliveries" className="space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="today-deliveries" className="text-ui-title text-ink">
            Today
          </h2>
          <p className="text-ui-caption text-muted" aria-live="polite">
            {allSkipped ? "You're off today" : `${receivingCount} of ${items.length} coming`}
          </p>
        </div>
        {openItems.length > 1 && !allSkipped && (
          <button
            type="button"
            disabled={pending}
            aria-busy={pending || undefined}
            onClick={handleSkipAll}
            className={actionClass("daily", "quiet", "-mr-2 shrink-0 px-2", "sm")}
          >
            <CalendarX2 className="h-5 w-5" aria-hidden="true" /> Skip all
          </button>
        )}
      </div>

      {allLocked ? (
        <Notice kind="info" title="Today is set">
          Changes closed at {cutoffs.map(clockLabel).join(", ")}. You can still skip tomorrow below.
        </Notice>
      ) : (
        <p className="flex items-center gap-1.5 text-ui-caption text-muted">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          Skip before the cutoff and you pay nothing that day.
        </p>
      )}

      <ul role="list" aria-label="Today's deliveries" className="divide-y divide-line overflow-hidden rounded-ui-card border border-line bg-surface">
        {items.map((item) => {
          const isBusy = busyId === item.subscriptionId;
          return (
            <li key={item.subscriptionId} className="flex min-h-14 items-center gap-3 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control bg-sunken text-brand-deep" aria-hidden="true">
                <AppIcon name={item.kind} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ui-body font-semibold text-ink">{item.productName}</span>
                <span className="mt-1 flex min-w-0 items-center gap-2">
                  <Pill tone={item.skipped ? "neutral" : "good"} className="shrink-0">
                    {item.skipped ? "Off today" : "Coming"}
                  </Pill>
                  <span className="min-w-0 truncate text-ui-caption text-muted">
                    {/* The cutoff leads so it never truncates at 360px; "1 unit" adds nothing, so a count shows only when it says something. */}
                    {[
                      item.locked ? null : `${item.skipped ? "Resume" : "Change"} by ${clockLabel(item.cutoffAt)}`,
                      item.skipped || (item.qty === 1 && item.unit === "unit") ? null : `${item.qty} ${item.qty === 1 ? item.unit : `${item.unit}s`}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Changes closed"}
                  </span>
                </span>
              </span>
              {item.locked ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-ui-caption font-semibold text-muted">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Locked
                </span>
              ) : (
                <AppButton
                  variant="secondary"
                  size="sm"
                  pending={isBusy}
                  disabled={pending && !isBusy}
                  onClick={() => handleToggleSingle(item)}
                  aria-label={item.skipped ? `${item.productName} is off today. Resume delivery` : `${item.productName} is coming today. Skip today`}
                  className="shrink-0"
                >
                  {item.skipped ? "Resume" : "Skip"}
                </AppButton>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
