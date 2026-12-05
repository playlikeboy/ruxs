"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { formatPermille } from "@/core/analytics";
import { formatINR } from "@/core/money";

export interface TableColumn {
  key: string;
  label: string;
  /** text sorts A to Z; the others sort as numbers. `inr` is integer paise, `share` is tenths of a percent. */
  kind: "text" | "int" | "inr" | "share";
}

export type TableRow = Record<string, string | number>;

function cell(v: string | number | undefined, kind: TableColumn["kind"]): string {
  if (v === undefined || v === "") return "";
  if (kind === "inr") return formatINR(Number(v));
  if (kind === "int") return Number(v).toLocaleString("en-IN");
  if (kind === "share") return formatPermille(Number(v));
  return String(v);
}

/** The table twin of a chart. Click a column heading to sort; the rows are already on the page, so sorting is instant. */
export function DataTable({ caption, columns, rows }: { caption: string; columns: TableColumn[]; rows: TableRow[] }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    return [...rows].sort((a, b) => {
      const x = a[sort.key] ?? "";
      const y = b[sort.key] ?? "";
      const cmp = col.kind === "text" ? String(x).localeCompare(String(y), "en-IN", { numeric: true }) : Number(x) - Number(y);
      return cmp * sort.dir;
    });
  }, [rows, columns, sort]);

  if (rows.length === 0) return <p className="px-4 py-3 text-sm text-muted">No rows for these filters.</p>;

  return (
    <div className="max-h-[26rem] overflow-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface">
          <tr className="border-b border-line text-xs text-muted">
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const numeric = c.kind !== "text";
              const Icon = !active ? ChevronsUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
              return (
                <th key={c.key} scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={`p-0 font-medium ${numeric ? "text-right" : ""}`}>
                  <button
                    type="button"
                    onClick={() => setSort(active ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: numeric ? -1 : 1 })}
                    className={`inline-flex min-h-11 w-full items-center gap-1 whitespace-nowrap px-4 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${numeric ? "justify-end" : ""} ${active ? "text-ink" : ""}`}
                  >
                    {c.label}
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {columns.map((c, ci) =>
                ci === 0 ? (
                  <th key={c.key} scope="row" className="max-w-[16rem] truncate px-4 py-2.5 font-medium text-ink">
                    {cell(r[c.key], c.kind)}
                  </th>
                ) : (
                  <td key={c.key} className={`whitespace-nowrap px-4 py-2.5 text-ink ${c.kind !== "text" ? "text-right tabular-nums" : ""}`}>
                    {cell(r[c.key], c.kind)}
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
