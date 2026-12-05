import { formatPermille, sharePermille } from "@/core/analytics";
import { fmtFull, type ValueFormat } from "./format";
import { textOn, type SeriesDef } from "./palette";

export interface Segment extends SeriesDef {
  value: number;
}

/**
 * One whole split into parts (a 100% bar): the share is printed inside a
 * block when it fits, and the list underneath gives every part's name,
 * amount and share, so nothing depends on colour or hover.
 */
export function SegmentedBar({ segments, format, ariaLabel, empty = "Nothing in this period." }: { segments: Segment[]; format: ValueFormat; ariaLabel: string; empty?: string }) {
  const total = segments.reduce((n, s) => n + s.value, 0);
  if (total <= 0) return <p className="text-sm text-muted">{empty}</p>;
  const live = segments.filter((s) => s.value > 0);
  return (
    <div>
      <div className="flex h-7 gap-[2px]" role="img" aria-label={ariaLabel}>
        {live.map((s) => {
          const share = sharePermille(s.value, total);
          return (
            <div
              key={s.key}
              title={`${s.label}: ${fmtFull(s.value, format)} (${formatPermille(share)})`}
              className="flex min-w-[3px] items-center rounded-[4px] pl-1.5 text-[11px] font-semibold tabular-nums"
              style={{ width: `${share / 10}%`, backgroundColor: s.color, color: textOn(s.color) }}
            >
              {share >= 150 ? formatPermille(share) : ""}
            </div>
          );
        })}
      </div>
      <ul className="mt-3 divide-y divide-line text-sm">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-3 py-1.5">
            <span className="flex min-w-0 items-center gap-2 text-ink">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: s.color }} />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="shrink-0 tabular-nums text-ink">
              <span className="font-semibold">{fmtFull(s.value, format)}</span>
              <span className="ml-2 inline-block w-12 text-right text-xs text-muted">{formatPermille(sharePermille(s.value, total))}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
