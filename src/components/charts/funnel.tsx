import { formatPermille, sharePermille } from "@/core/analytics";
import { ORDINAL } from "./palette";

export interface FunnelStep {
  label: string;
  value: number;
  note?: string;
}

/** Ordered stages as bars against the first stage. One hue, darker with each stage, because the order is the point. */
export function Funnel({ steps, empty = "Nothing entered this funnel in the period." }: { steps: FunnelStep[]; empty?: string }) {
  const base = steps[0]?.value ?? 0;
  if (base <= 0) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...steps.map((s) => s.value));
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={s.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 text-ink">
              {s.label}
              {s.note && <span className="ml-2 text-xs text-muted">{s.note}</span>}
            </span>
            <span className="shrink-0 tabular-nums text-ink">
              <span className="font-semibold">{s.value.toLocaleString("en-IN")}</span>
              <span className="ml-2 inline-block w-12 text-right text-xs text-muted">{i === 0 ? "100%" : formatPermille(sharePermille(s.value, base))}</span>
            </span>
          </div>
          <div className="mt-1.5 h-3" aria-hidden="true">
            <div
              className="h-full rounded-r-[4px]"
              style={{ width: `${(s.value / max) * 100}%`, minWidth: s.value > 0 ? 2 : 0, backgroundColor: ORDINAL[Math.min(i, ORDINAL.length - 1)] }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
