import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { delta, formatDelta } from "@/core/analytics";

export interface Kpi {
  label: string;
  value: string;
  /** Raw numbers for the change against the previous period. Leave out for a figure with nothing to compare. */
  current?: number;
  previous?: number | null;
  /** When false, a rise is bad news (cancellations, refunds). */
  upIsGood?: boolean;
  /** Small print under the value. */
  note?: string;
}

/** A row of headline figures in one divided surface. The change is a signed percentage with an arrow, so it never rests on colour. */
export function KpiTiles({ items, compareLabel }: { items: Kpi[]; compareLabel: string | null }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
      {items.map((k) => {
        const d = k.current !== undefined && k.previous !== null && k.previous !== undefined ? delta(k.current, k.previous) : null;
        const good = d && d.direction !== "flat" ? (d.direction === "up") === (k.upIsGood ?? true) : null;
        const Icon = !d || d.direction === "flat" ? Minus : d.direction === "up" ? ArrowUpRight : ArrowDownRight;
        return (
          <div key={k.label} className="min-w-0 bg-surface px-4 py-3.5">
            <dt className="text-xs font-medium text-muted">{k.label}</dt>
            <dd className="mt-1 break-words text-xl font-semibold text-ink sm:text-2xl">{k.value}</dd>
            {d && compareLabel && (
              <dd className="mt-1 flex flex-wrap items-center gap-x-1 text-xs">
                <span className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${good === null ? "text-muted" : good ? "text-good" : "text-bad"}`}>
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDelta(d)}
                </span>
                <span className="text-muted">{compareLabel}</span>
              </dd>
            )}
            {k.note && <dd className="mt-1 text-xs text-muted">{k.note}</dd>}
          </div>
        );
      })}
    </dl>
  );
}
