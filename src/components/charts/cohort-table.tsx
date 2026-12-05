import { formatMonth, formatPermille, type CohortRow } from "@/core/analytics";
import { SEQUENTIAL, textOn } from "./palette";

/** Retention table: each row is the households that first ordered in a month, each cell the share that ordered again N months later. */
export function CohortTable({ rows, who }: { rows: CohortRow[]; who: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted">No first orders in the last six months yet.</p>;
  const width = rows[0]!.cells.length;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-[2px] text-sm">
        <caption className="sr-only">
          {who} by the month of their first order, and the share that ordered again in each later month.
        </caption>
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="w-28 py-1.5 pr-3 text-left font-medium">
              First order
            </th>
            <th scope="col" className="w-24 py-1.5 pr-3 text-right font-medium">
              {who}
            </th>
            {Array.from({ length: width }, (_, o) => (
              <th key={o} scope="col" className="py-1.5 text-center font-medium">
                {o === 0 ? "Month 0" : `+${o}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.cohort}>
              <th scope="row" className="whitespace-nowrap py-1.5 pr-3 text-left font-medium text-ink">
                {formatMonth(r.cohort)}
              </th>
              <td className="py-1.5 pr-3 text-right tabular-nums text-ink">{r.size.toLocaleString("en-IN")}</td>
              {r.cells.map((c, o) => {
                if (!c) return <td key={o} className="rounded-[4px] text-center text-xs text-muted/60" aria-label="Not reached yet" />;
                const step = c.active === 0 ? 0 : Math.min(SEQUENTIAL.length - 1, 1 + Math.floor((c.permille * (SEQUENTIAL.length - 2)) / 1000));
                const fill = SEQUENTIAL[step]!;
                return (
                  <td
                    key={o}
                    title={`${c.active.toLocaleString("en-IN")} of ${r.size.toLocaleString("en-IN")}`}
                    className="rounded-[4px] px-1 py-1.5 text-center text-xs font-medium tabular-nums"
                    style={{ backgroundColor: fill, color: textOn(fill) }}
                  >
                    {formatPermille(c.permille)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
