import { fmtFull, type ValueFormat } from "./format";
import { SERIES } from "./palette";

export interface RankRow {
  key: string;
  label: string;
  value: number;
  /** Secondary text beside the label, e.g. "42 orders". */
  note?: string;
}

/**
 * Ranked horizontal bars: one measure, one colour (the bars are one series,
 * so there is no legend). Largest first; the caller sorts and trims.
 */
export function RankBars({ rows, format, color = SERIES[0], empty = "Nothing in this period." }: { rows: RankRow[]; format: ValueFormat; color?: string; empty?: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} title={`${r.label}: ${fmtFull(r.value, format)}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">
              {r.label}
              {r.note && <span className="ml-2 text-xs text-muted">{r.note}</span>}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{fmtFull(r.value, format)}</span>
          </div>
          <div className="mt-1.5 h-2" aria-hidden="true">
            <div className="h-full rounded-r-[4px]" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value > 0 ? 2 : 0, backgroundColor: color }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
