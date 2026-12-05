import "server-only";

/**
 * Server-side CSV export: RFC 4180 cells, a formula-injection guard, a UTF-8
 * BOM for Excel and a streamed Response that reads the database in keyset
 * batches, so memory and Worker CPU stay flat however long the list is.
 */

export type CsvCell = string | number | boolean | null | undefined;

/** Text a spreadsheet would run as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;
/** A plain number, e.g. "-349.50": safe, and money must stay a number in the sheet. */
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/**
 * One CSV cell. Text starting with = + - @ tab or CR gets a leading apostrophe
 * so a spreadsheet never runs it as a formula; numbers pass through untouched.
 */
export function csvCell(value: CsvCell): string {
  if (value == null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  let v = value;
  if (FORMULA_START.test(v) && !PLAIN_NUMBER.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** One CSV record, CRLF-terminated (RFC 4180). */
export function csvLine(cells: readonly CsvCell[]): string {
  return cells.map(csvCell).join(",") + "\r\n";
}

/** Integer paise to rupee text with two decimals: 34950 → "349.50", -5 → "-0.05". Integer maths only. */
export function paiseToRupees(paise: number | null | undefined): string {
  if (paise == null || !Number.isFinite(paise)) return "";
  const p = Math.trunc(paise);
  const abs = Math.abs(p);
  return `${p < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const IST_OFFSET_MS = 330 * 60_000;

/** A moment as India time, "2026-12-05 14:03:22". Blank for null. */
export function istDateTime(d: Date | null | undefined): string {
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 19).replace("T", " ");
}

/** A moment as an India-time date, "2026-12-05". */
export function istDate(d: Date | null | undefined): string {
  return istDateTime(d).slice(0, 10);
}

/** An IST calendar date (YYYY-MM-DD) as the instant that day starts. Null when it is not a real date. */
export function istDayStart(day: string | null | undefined): Date | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T00:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const CSV_BOM = "﻿";
/** Rows per database round trip. Each batch is a fresh connection on Workers (maxUses: 1), so keep the count of batches low. */
export const CSV_EXPORT_BATCH = 1000;
export const CSV_EXPORT_MAX_ROWS = 50_000;

/** A column set: stable header names and the cells for one row. */
export interface CsvColumns<R> {
  headers: readonly string[];
  row(r: R): CsvCell[];
}

/** Builds a column set from `header: getter` pairs; header order is the object's key order. */
export function csvColumns<R>(spec: Record<string, (r: R) => CsvCell>): CsvColumns<R> {
  const headers = Object.keys(spec);
  const getters = Object.values(spec);
  return { headers, row: (r) => getters.map((g) => g(r)) };
}

export interface CsvExport<R> extends CsvColumns<R> {
  /** File name stem: "<resource>" becomes "<resource>-YYYY-MM-DD.csv". */
  resource: string;
  /**
   * The next rows in a stable keyset order. `after` is the last row of the
   * previous batch (null for the first). Return fewer than `limit` rows, or
   * none, when the list is finished.
   * Runs while the body streams, after the handler has returned: it must not
   * read cookies(), headers() or call an auth guard. Do that first, and close
   * over the database handle and the ids it gave you.
   */
  fetch(after: R | null, limit: number): Promise<R[]>;
  /** Called once after the last row is written (not when the download is aborted). */
  onDone?(rowCount: number): Promise<void> | void;
}

/** A small list that is read in one go: returned once, then the export ends. */
export function oneShot<R>(load: () => Promise<R[]>): CsvExport<R>["fetch"] {
  return async (after) => (after === null ? load() : []);
}

export function csvFilename(resource: string, now = new Date()): string {
  const stem = resource.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "export";
  return `${stem}-${istDate(now)}.csv`;
}

export const truncatedNotice = (maxRows: number) =>
  `# Export stopped at ${maxRows} rows. Narrow the filters or the date range and export again for the rest.`;
export const FAILED_NOTICE = "# Export failed part-way. This file is incomplete: export again.";

/**
 * Streams the export as a CSV download. Rows are pulled batch by batch as the
 * client reads, capped at `maxRows` with a trailing notice row when cut short.
 * Call the surface's auth guard before this: the response starts immediately.
 */
export function csvExportResponse<R>(
  exp: CsvExport<R>,
  opts: { batchSize?: number; maxRows?: number; now?: Date } = {}
): Response {
  const batchSize = Math.max(1, opts.batchSize ?? CSV_EXPORT_BATCH);
  const maxRows = Math.max(1, opts.maxRows ?? CSV_EXPORT_MAX_ROWS);
  const enc = new TextEncoder();
  let after: R | null = null;
  let sent = 0;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(enc.encode(CSV_BOM + csvLine(exp.headers)));
    },
    async pull(controller) {
      try {
        const capped = sent >= maxRows;
        // At the cap, look one row ahead so the notice is only written when rows were really left out.
        const limit = capped ? 1 : Math.min(batchSize, maxRows - sent);
        const rows = await exp.fetch(after, limit);
        if (capped) {
          if (rows.length > 0) controller.enqueue(enc.encode(csvLine([truncatedNotice(maxRows)])));
        } else if (rows.length > 0) {
          let chunk = "";
          for (const r of rows) chunk += csvLine(exp.row(r));
          controller.enqueue(enc.encode(chunk));
          sent += rows.length;
          after = rows[rows.length - 1]!;
          if (rows.length === limit) return; // maybe more: wait for the next pull
        }
        await exp.onDone?.(sent);
        controller.close();
      } catch (err) {
        console.error("[export]", exp.resource, err instanceof Error ? err.message : err);
        controller.enqueue(enc.encode(csvLine([FAILED_NOTICE])));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFilename(exp.resource, opts.now)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
