import { Check } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type Step = { label: string; /** When it happened or is expected ("Today, 12:40"). */ when?: string };

/**
 * Where an order or booking is: a vertical list of steps, done ones ticked,
 * the current one named in words ("Current step") as well as colour.
 * `current` is the index of the step in progress; steps.length means all done.
 * `stopped` replaces the remaining steps with one red line (Cancelled, Refunded).
 */
export function StatusSteps({ steps, current, stopped, tone = "daily", className }: { steps: Step[]; current: number; stopped?: string; tone?: AppTone; className?: string }) {
  const t = TONE[tone];
  const shown = stopped ? steps.slice(0, current) : steps;
  return (
    <ol className={cn("space-y-0", className)}>
      {shown.map((s, i) => {
        const done = i < current;
        const now = i === current && !stopped;
        const last = i === shown.length - 1 && !stopped;
        return (
          <li key={s.label} className="relative flex gap-3 pb-5 last:pb-0">
            {!last && <span aria-hidden="true" className={cn("absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-0.5", done ? "bg-good" : t.sunken)} />}
            <span
              aria-hidden="true"
              className={cn(
                "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                done ? "border-good bg-good text-white" : now ? "border-accent bg-surface" : cn(t.border, t.surface)
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : now ? <span className="h-2 w-2 rounded-full bg-accent" /> : null}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn("text-ui-body", done || now ? cn("font-semibold", t.ink) : t.muted)}>
                {s.label}
                <span className="sr-only">{done ? " (done)" : now ? " (current step)" : " (not yet)"}</span>
              </p>
              {s.when && <p className={cn("text-ui-caption tabular-nums", t.muted)}>{s.when}</p>}
            </div>
          </li>
        );
      })}
      {stopped && (
        <li className="flex gap-3">
          <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-bad text-white">
            <span className="h-0.5 w-2.5 rounded bg-white" />
          </span>
          <p className="pt-0.5 text-ui-body font-semibold text-bad">{stopped}</p>
        </li>
      )}
    </ol>
  );
}
