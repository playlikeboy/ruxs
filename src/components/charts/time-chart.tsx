import { niceScale } from "@/core/analytics";
import { fmtAxis, fmtFull, type ValueFormat } from "./format";
import { Legend } from "./legend";
import type { SeriesDef } from "./palette";

export interface TimeSeries extends SeriesDef {
  values: number[];
}

/**
 * Line, area or stacked-bar chart over time buckets. Server-rendered: the
 * plot is CSS and one stretched SVG, the hover read-out is plain CSS, so no
 * script ships. Every value is also in the table under the chart.
 */
export function TimeChart({
  labels,
  ticks,
  series,
  mode,
  format,
  ariaLabel,
  height = 208,
}: {
  /** Full bucket label for the read-out, e.g. "Week of 30 Nov". */
  labels: string[];
  /** Short axis label per bucket. */
  ticks: string[];
  series: TimeSeries[];
  mode: "line" | "area" | "stacked";
  format: ValueFormat;
  ariaLabel: string;
  height?: number;
}) {
  const n = labels.length;
  const stackTotals = labels.map((_, i) => series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0));
  const max = mode === "stacked" ? Math.max(0, ...stackTotals) : Math.max(0, ...series.flatMap((s) => s.values));
  const scale = niceScale(max);
  const pct = (v: number) => (v / scale.top) * 100;
  const x = (i: number) => ((i + 0.5) / n) * 100;

  // At most six axis labels; every other one is dropped on a phone.
  const stride = Math.max(1, Math.ceil(n / 6));
  const shown = labels.map((_, i) => i).filter((i) => (n - 1 - i) % stride === 0);

  return (
    <figure className="min-w-0">
      {series.length > 1 && <Legend series={series} mark={mode === "stacked" ? "bar" : "line"} className="mb-3" />}
      <div className="flex" role="img" aria-label={ariaLabel}>
        <div className="relative w-11 shrink-0" style={{ height }} aria-hidden="true">
          {scale.ticks.map((t) => (
            <span key={t} className="absolute right-2 translate-y-1/2 text-[11px] leading-none tabular-nums text-muted" style={{ bottom: `${pct(t)}%` }}>
              {fmtAxis(t, format)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height }}>
          {scale.ticks.map((t) => (
            <span key={t} aria-hidden="true" className={`absolute inset-x-0 border-t ${t === 0 ? "border-ink/25" : "border-line"}`} style={{ bottom: `${pct(t)}%` }} />
          ))}

          {mode !== "stacked" && n > 0 && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
              {series.map((s, si) => {
                const pts = s.values.map((v, i) => `${x(i).toFixed(2)},${(100 - pct(v)).toFixed(2)}`);
                const line = n === 1 ? `M0,${(100 - pct(s.values[0] ?? 0)).toFixed(2)} L100,${(100 - pct(s.values[0] ?? 0)).toFixed(2)}` : `M${pts.join(" L")}`;
                return (
                  <g key={s.key}>
                    {mode === "area" && si === 0 && n > 1 && <path d={`M${x(0).toFixed(2)},100 L${pts.join(" L")} L${x(n - 1).toFixed(2)},100 Z`} fill={s.color} fillOpacity={0.1} />}
                    <path d={line} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </g>
                );
              })}
            </svg>
          )}
          {mode !== "stacked" &&
            n > 0 &&
            series.map((s) => (
              <span
                key={s.key}
                aria-hidden="true"
                className="absolute h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-surface"
                style={{ left: `${x(n - 1)}%`, bottom: `${pct(s.values[n - 1] ?? 0)}%`, backgroundColor: s.color }}
              />
            ))}

          <div className="absolute inset-0 flex">
            {labels.map((label, i) => {
              const live = series.filter((s) => (s.values[i] ?? 0) > 0);
              const top = live[live.length - 1]?.key;
              return (
                <div key={i} className="group relative flex min-w-0 flex-1 items-end justify-center px-px sm:px-0.5">
                  {mode === "stacked" && (
                    <div className="flex h-full w-full max-w-6 flex-col-reverse gap-[2px]">
                      {live.map((s) => (
                        <span
                          key={s.key}
                          className={`w-full shrink-0 group-hover:opacity-80 ${s.key === top ? "rounded-t-[4px]" : ""}`}
                          style={{ height: `${pct(s.values[i] ?? 0)}%`, minHeight: 2, backgroundColor: s.color }}
                        />
                      ))}
                    </div>
                  )}
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-ink/30 opacity-0 group-hover:opacity-100" />
                  <div
                    className={`pointer-events-none invisible absolute top-0 z-20 w-max max-w-[220px] rounded-[8px] border border-line bg-surface px-2.5 py-2 text-xs shadow-sm group-hover:visible ${
                      i < n / 2 ? "left-1/2 ml-2" : "right-1/2 mr-2"
                    }`}
                  >
                    <p className="font-medium text-muted">{label}</p>
                    <ul className="mt-1 space-y-0.5">
                      {series.map((s) => (
                        <li key={s.key} className="flex items-center gap-1.5">
                          <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                          <span className="font-semibold tabular-nums text-ink">{fmtFull(s.values[i] ?? 0, format)}</span>
                          <span className="truncate text-muted">{s.label}</span>
                        </li>
                      ))}
                      {mode === "stacked" && series.length > 1 && (
                        <li className="flex items-center gap-1.5 border-t border-line pt-1">
                          <span className="w-3 shrink-0" />
                          <span className="font-semibold tabular-nums text-ink">{fmtFull(stackTotals[i] ?? 0, format)}</span>
                          <span className="text-muted">Total</span>
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="relative ml-11 mt-1.5 h-4" aria-hidden="true">
        {shown.map((i, pos) => (
          <span
            key={i}
            className={`absolute -translate-x-1/2 whitespace-nowrap text-[11px] leading-none tabular-nums text-muted ${(shown.length - 1 - pos) % 2 === 1 ? "hidden sm:block" : ""}`}
            style={{ left: `${x(i)}%` }}
          >
            {ticks[i]}
          </span>
        ))}
      </div>
    </figure>
  );
}
