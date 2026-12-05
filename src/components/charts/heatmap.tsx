import { WEEKDAYS } from "@/core/analytics";
import { SEQUENTIAL, sequentialStep } from "./palette";

const HOUR_LABELS: Record<number, string> = { 0: "12am", 6: "6am", 12: "12pm", 18: "6pm" };
const hourRange = (h: number) => `${String(h).padStart(2, "0")}:00 to ${String((h + 1) % 24).padStart(2, "0")}:00`;

/**
 * Weekday by hour-of-day grid (India time). One hue, light to dark; an empty
 * hour is the neutral step. `cells[weekday][hour]`, Monday first.
 */
export function Heatmap({ cells, unit, ariaLabel }: { cells: number[][]; unit: string; ariaLabel: string }) {
  const max = Math.max(0, ...cells.flat());
  if (max === 0) return <p className="text-sm text-muted">No orders with a recorded time in this period.</p>;
  let peak = { d: 0, h: 0, v: 0 };
  cells.forEach((row, d) => row.forEach((v, h) => v > peak.v && (peak = { d, h, v })));
  const cols = { gridTemplateColumns: "2rem repeat(24, minmax(0, 1fr))" };
  return (
    <div>
      <p className="mb-3 text-sm text-ink">
        Busiest: <span className="font-semibold">{WEEKDAYS[peak.d]}</span>, {hourRange(peak.h)} ({peak.v.toLocaleString("en-IN")} {unit})
      </p>
      <div role="img" aria-label={ariaLabel}>
        <div className="grid gap-[2px]" style={cols} aria-hidden="true">
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="relative h-4">
              {HOUR_LABELS[h] && <span className="absolute left-0 whitespace-nowrap text-[11px] leading-none text-muted">{HOUR_LABELS[h]}</span>}
            </span>
          ))}
        </div>
        {cells.map((row, d) => (
          <div key={d} className="mt-[2px] grid gap-[2px]" style={cols}>
            <span className="self-center text-[11px] leading-none text-muted" aria-hidden="true">
              {WEEKDAYS[d]}
            </span>
            {row.map((v, h) => (
              <span
                key={h}
                title={`${WEEKDAYS[d]} ${hourRange(h)}: ${v.toLocaleString("en-IN")} ${unit}`}
                className="h-4 rounded-[2px] sm:h-6 hover:outline hover:outline-1 hover:outline-ink/50"
                style={{ backgroundColor: SEQUENTIAL[sequentialStep(v, max)] }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-muted" aria-hidden="true">
        <span>0</span>
        <span className="flex gap-[2px]">
          {SEQUENTIAL.map((c) => (
            <span key={c} className="h-2.5 w-4 rounded-[2px]" style={{ backgroundColor: c }} />
          ))}
        </span>
        <span className="tabular-nums">
          {max.toLocaleString("en-IN")} {unit}
        </span>
      </div>
    </div>
  );
}
