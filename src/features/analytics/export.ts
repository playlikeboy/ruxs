import "server-only";

import type { TableSpec } from "@/components/charts/chart-card";
import type { TableRow } from "@/components/charts/data-table";
import { csvExportResponse, oneShot, paiseToRupees, type CsvCell } from "@/lib/csv-export";

/**
 * Sends one analytics table as a CSV download through the shared export
 * helper. Money columns are rupees with two decimals (from integer paise),
 * shares are percentages. Call the surface's auth guard first.
 */
export function tableCsvResponse(resource: string, spec: TableSpec | undefined): Response {
  if (!spec) return new Response("Unknown table", { status: 404 });
  const headers = spec.columns.map((c) => (c.kind === "inr" ? `${c.label} (INR)` : c.kind === "share" ? `${c.label} (%)` : c.label));
  const row = (r: TableRow): CsvCell[] =>
    spec.columns.map((c) => {
      const v = r[c.key];
      if (v === undefined || v === "") return "";
      if (c.kind === "inr") return paiseToRupees(Number(v));
      if (c.kind === "share") return (Number(v) / 10).toFixed(1);
      if (c.kind === "int") return Number(v);
      return String(v);
    });
  return csvExportResponse<TableRow>({ resource: `${resource}-${spec.key}`, headers, row, fetch: oneShot(async () => spec.rows) });
}
