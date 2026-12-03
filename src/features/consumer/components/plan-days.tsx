"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { endMySubscription, setMyDay } from "@/features/consumer/actions";

export interface PlanDay {
  date: string;
  weekday: string;
  dayNum: string;
  scheduled: boolean;
  skipped: boolean;
  locked: boolean;
}

export function PlanDays({ subscriptionId, days }: { subscriptionId: string; days: PlanDay[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function change(date: string, kind: "skip" | "deliver") {
    startTransition(async () => {
      const res = await setMyDay({ subscriptionId, serviceDate: date, kind });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      // A skip after the cutoff changes the charge, not the count: the store's late rule may still bill it.
      toast.success(kind === "deliver" ? "Back on for that day" : res.isLate ? "Skipped. It was after the cutoff, so the store may still charge for it." : "Skipped. You won't be charged for it.");
      router.refresh();
    });
  }

  return (
    <ul role="list" aria-label="Next 7 days" className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {days.map((d) => {
        const on = d.scheduled && !d.skipped;
        return (
          <li key={d.date} className="shrink-0">
            <button
              type="button"
              disabled={pending || !d.scheduled || d.locked}
              onClick={() => change(d.date, d.skipped ? "deliver" : "skip")}
              aria-label={`${d.weekday} ${d.dayNum}: ${!d.scheduled ? "no delivery" : d.locked ? (on ? "delivering, changes closed" : "off, changes closed") : d.skipped ? "off, tap to restore" : "delivering, tap to skip"}`}
              className={
                "flex w-14 flex-col items-center gap-0.5 rounded-ui-control border py-2 transition-[background-color,border-color,transform] duration-150 ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98] disabled:active:scale-100 motion-reduce:transform-none " +
                (!d.scheduled
                  ? "border-dashed border-line bg-transparent text-muted"
                  : on
                    ? "border-line bg-surface text-good hover:border-ink/30"
                    : "border-bad/25 bg-bad/10 text-bad")
              }
            >
              <span className="text-ui-caption font-semibold capitalize">{d.weekday}</span>
              <span className={"text-ui-title tabular-nums " + (d.scheduled ? "text-ink" : "text-muted")}>{d.dayNum}</span>
              <span className="inline-flex items-center gap-0.5 text-ui-caption font-semibold">
                {d.scheduled && d.locked && <Lock className="h-3 w-3" aria-hidden="true" />}
                {!d.scheduled ? "None" : on ? "On" : "Off"}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function EndPlanButton({ subscriptionId }: { subscriptionId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("End this plan? Deliveries stop after today.")) return;
        startTransition(async () => {
          const res = await endMySubscription({ subscriptionId });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Plan ended");
            router.refresh();
          }
        });
      }}
      aria-busy={pending || undefined}
      className="-mr-2 inline-flex min-h-11 shrink-0 items-center rounded-ui-control px-2 text-ui-body font-semibold text-bad transition-colors duration-150 hover:bg-bad/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
    >
      {pending ? "Ending…" : "End plan"}
    </button>
  );
}
