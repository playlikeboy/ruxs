import type { SeriesDef } from "./palette";

/** Names every series beside a swatch shaped like its mark. Text stays in ink, never the series colour. */
export function Legend({ series, mark = "bar", className = "" }: { series: SeriesDef[]; mark?: "bar" | "line"; className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted ${className}`}>
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={mark === "line" ? "h-0.5 w-3.5 rounded-full" : "h-2.5 w-2.5 rounded-[3px]"}
            style={{ backgroundColor: s.color }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  );
}
