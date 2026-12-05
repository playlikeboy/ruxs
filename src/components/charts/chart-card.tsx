import { ExportCsvLink } from "@/components/ui/export-csv-link";
import { DataTable, type TableColumn, type TableRow } from "./data-table";

export interface TableSpec {
  /** Stable key, also the `table` param of the CSV export. */
  key: string;
  title: string;
  columns: TableColumn[];
  rows: TableRow[];
}

/**
 * One chart with its heading, a one-line reading note and, folded under it,
 * the same numbers as a sortable table with a CSV download. A flat bordered
 * surface: never nest one inside another.
 */
export function ChartCard({
  id,
  title,
  note,
  table,
  exportHref,
  className = "",
  children,
}: {
  id: string;
  title: string;
  note?: React.ReactNode;
  table?: TableSpec;
  /** Builds the CSV link for a table key. */
  exportHref?: (tableKey: string) => string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`min-w-0 rounded-card border border-line bg-surface ${className}`}>
      <div className="px-4 pt-4">
        <h2 id={id} className="text-base font-semibold text-ink">
          {title}
        </h2>
        {note && <p className="mt-0.5 text-xs leading-5 text-muted">{note}</p>}
      </div>
      <div className="p-4">{children}</div>
      {table && (
        <details className="group border-t border-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-xs font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
            <span>
              <span className="group-open:hidden">Show data table</span>
              <span className="hidden group-open:inline">Hide data table</span>
              <span className="ml-1.5 font-normal tabular-nums">({table.rows.length.toLocaleString("en-IN")} rows)</span>
            </span>
          </summary>
          <DataTable caption={table.title} columns={table.columns} rows={table.rows} />
          {exportHref && table.rows.length > 0 && (
            <div className="border-t border-line px-4 py-3">
              <ExportCsvLink href={exportHref(table.key)} count={table.rows.length} size="sm" />
            </div>
          )}
        </details>
      )}
    </section>
  );
}
