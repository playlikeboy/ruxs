"use client";

import { useId, useRef, useState } from "react";
import { Download, FileUp } from "lucide-react";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { ExportCsvLink, exportCsvHref } from "@/components/ui/export-csv-link";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { AdminDialog } from "@/features/admin/components/admin-dialog";
import { bulkUpdateStoreStock, importStoreProducts } from "../admin-actions";
import type { StoreBulkStockResult, StoreImportResult, StoreImportRowError } from "../types";
import { DialogButtons, ErrorNote } from "./seller-ui";
import { useStoreAction } from "./use-store-action";

const MAX_FILE_BYTES = 1_000_000;

function download(file: { filename: string; csv: string }) {
  // The BOM makes Excel read the file as UTF-8, so ₹ and Indian names stay intact.
  const url = URL.createObjectURL(new Blob(["\uFEFF", file.csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const rowsText = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** A starter file for the product import: the header row plus one example row to overwrite. */
export function ImportTemplateButton({ headers, sample }: { headers: readonly string[]; sample: Record<string, string> }) {
  return (
    <button
      type="button"
      onClick={() => download({ filename: "ruxs-products-template.csv", csv: `${headers.join(",")}\n${headers.map((h) => cell(sample[h] ?? "")).join(",")}\n` })}
      className={buttonClass("secondary", "sm")}
    >
      <Download className="h-4 w-4" aria-hidden="true" /> Blank template
    </button>
  );
}

type ExportFilters = Record<string, string | number | boolean | null | undefined>;

/**
 * Products as a CSV made on the server (/seller-portal/export/products), in
 * the import's own columns. Pass the list's filters to export what is on
 * screen across every page; with none it is every product that is not archived.
 */
export function ExportProductsButton({ filters, count }: { filters?: ExportFilters; count?: number }) {
  return <ExportCsvLink href={exportCsvHref("/seller-portal/export/products", filters)} count={count} size="sm" />;
}

/**
 * Orders as a CSV made on the server (/seller-portal/export/orders): every
 * order matching the list's filters (status, search, payment, partner, dates).
 * The file holds names, phones and addresses, so it stays inside the team.
 */
export function ExportOrdersButton({ filters, count }: { filters?: ExportFilters; count?: number }) {
  return <ExportCsvLink href={exportCsvHref("/seller-portal/export/orders", filters)} count={count} size="sm" />;
}

/** Picks a .csv file and hands its text to the caller. */
function CsvFilePicker({ onText, disabled }: { onText: (text: string, name: string) => void; disabled: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <>
      <input
        ref={ref}
        id={id}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > MAX_FILE_BYTES) return void toast.error("That file is over 1 MB. Split it into smaller files.");
          onText(await file.text(), file.name);
        }}
      />
      <button type="button" disabled={disabled} onClick={() => ref.current?.click()} className={buttonClass("secondary", "md")}>
        <FileUp className="h-4 w-4" aria-hidden="true" /> Choose a CSV file
      </button>
    </>
  );
}

function RowErrors({ errors }: { errors: StoreImportRowError[] }) {
  if (errors.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-control border border-line">
      <table className="w-full min-w-[26rem] text-left text-sm">
        <caption className="border-b border-line bg-bg px-3 py-2 text-left text-xs font-semibold text-bad">
          {rowsText(errors.length)} skipped. Fix them in the file and import again.
        </caption>
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            <th scope="col" className="px-3 py-2 font-semibold">Line</th>
            <th scope="col" className="px-3 py-2 font-semibold">SKU</th>
            <th scope="col" className="px-3 py-2 font-semibold">Problem</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {errors.map((e, i) => (
            <tr key={`${e.line}-${i}`}>
              <td className="px-3 py-2 tabular-nums text-muted">{e.line}</td>
              <td className="px-3 py-2 font-medium text-ink">{e.sku ?? "—"}</td>
              <td className="px-3 py-2 text-ink">{e.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Add or update products from a spreadsheet. Check first, then import; bad rows are reported and skipped. */
export function ProductImportTool() {
  const { pending, error, run } = useStoreAction();
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [result, setResult] = useState<StoreImportResult | null>(null);
  const [confirming, setConfirming] = useState(false);

  function go(dryRun: boolean) {
    setConfirming(false);
    run(() => importStoreProducts({ csv, dryRun }), {
      refresh: !dryRun,
      success: (r) =>
        dryRun
          ? null
          : r.result.dryRun
            ? null
            : `${r.result.created} added, ${r.result.updated} updated${r.result.errors.length ? `, ${r.result.errors.length} skipped` : ""}`,
      onOk: (r) => setResult(r.result),
    });
  }

  const valid = result ? result.created + result.updated : 0;
  // Import only what was just checked: any edit to the text clears the result.
  const checked = !!result && result.dryRun && valid > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <CsvFilePicker
          disabled={pending}
          onText={(text, name) => {
            setCsv(text);
            setFileName(name);
            setResult(null);
          }}
        />
        {fileName && <span className="break-all text-sm text-muted">{fileName}</span>}
      </div>
      <Field label="Or paste the CSV here" htmlFor="imp-csv" hint="First line is the header. Only the sku column is required. Up to 500 rows.">
        <Textarea
          id="imp-csv"
          rows={6}
          spellCheck={false}
          value={csv}
          onChange={(e) => {
            setCsv(e.target.value);
            setFileName(null);
            setResult(null);
          }}
          placeholder={"sku,name,category,price,stock\nRS-ROBO-001,Line-follower robot kit,robotics,1499,20"}
          className="font-mono text-base"
        />
      </Field>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending || !csv.trim()} onClick={() => go(true)} className={buttonClass(checked ? "secondary" : "primary", "md")}>
          {pending && !confirming ? "Checking…" : "1. Check the file"}
        </button>
        <button type="button" disabled={pending || !checked} aria-busy={pending} onClick={() => setConfirming(true)} className={buttonClass(checked ? "primary" : "secondary", "md")}>
          {checked ? `2. Import ${rowsText(valid)}` : "2. Import"}
        </button>
        {(csv || result) && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setCsv("");
              setFileName(null);
              setResult(null);
            }}
            className={buttonClass("ghost", "md")}
          >
            Start over
          </button>
        )}
      </div>
      {!checked && csv.trim() && !result && <p className="text-xs text-muted">Check first: nothing is saved until you press Import.</p>}
      <AdminDialog
        open={confirming}
        onClose={() => !pending && setConfirming(false)}
        busy={pending}
        tone="accent"
        icon={<FileUp className="h-5 w-5" />}
        title={`Import ${rowsText(valid)}?`}
        description={
          result
            ? `${result.created} new ${result.created === 1 ? "product" : "products"} will be added and ${result.updated} existing ${result.updated === 1 ? "one" : "ones"} overwritten with the file's values.${result.errors.length ? ` ${rowsText(result.errors.length)} with problems will be skipped.` : ""} Importing the same file twice is safe: rows are matched by SKU.`
            : ""
        }
      >
        <DialogButtons pending={pending} dismiss="Cancel" confirm="Import" busyText="Importing…" onCancel={() => setConfirming(false)} onConfirm={() => go(false)} />
      </AdminDialog>
      {result && (
        <div className="space-y-3" role="status">
          <p className="text-sm text-ink">
            <span className="font-semibold">{result.dryRun ? "Nothing was saved." : "Imported."}</span>{" "}
            <span className="tabular-nums">
              {rowsText(result.totalRows)} read: {result.created} {result.dryRun ? "to add" : "added"}, {result.updated} {result.dryRun ? "to update" : "updated"},{" "}
              {result.errors.length} with problems.
            </span>
            {result.dryRun && valid > 0 ? " Press Import to save the good rows." : ""}
            {result.dryRun && valid === 0 && result.errors.length > 0 ? " No row can be imported yet." : ""}
          </p>
          <RowErrors errors={result.errors} />
        </div>
      )}
    </div>
  );
}

/** Set or add stock for many SKUs at once from a two-column CSV. */
export function BulkStockTool() {
  const { pending, error, run } = useStoreAction();
  const [csv, setCsv] = useState("");
  const [mode, setMode] = useState<"set" | "add">("set");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<StoreBulkStockResult | null>(null);
  // "Add" is not repeatable (a second run adds again), so it must be checked first and can't be re-sent.
  const checked = !!result && result.dryRun === true && result.updated > 0;

  function go(dryRun: boolean) {
    run(() => bulkUpdateStoreStock({ mode, csv, note: note || undefined, dryRun }), {
      refresh: !dryRun,
      success: (r) => (dryRun || r.result.dryRun ? null : `${r.result.updated} updated, ${r.result.unchanged} unchanged${r.result.errors.length ? `, ${r.result.errors.length} skipped` : ""}`),
      onOk: (r) => setResult(r.result),
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    go(!checked);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What the numbers mean" htmlFor="bs-mode" hint={mode === "set" ? "For a stock count. Safe to run twice." : "For a delivery. Running it twice adds twice."}>
          <Select
            id="bs-mode"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as "set" | "add");
              setResult(null);
            }}
          >
            <option value="set">Set stock to this number</option>
            <option value="add">Add this many (minus removes)</option>
          </Select>
        </Field>
        <Field label="Note" htmlFor="bs-note" hint="Optional. Saved on every stock change.">
          <Input id="bs-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="November stock count" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <CsvFilePicker
          disabled={pending}
          onText={(text) => {
            setCsv(text);
            setResult(null);
          }}
        />
      </div>
      <Field label="Or paste sku,stock lines" htmlFor="bs-csv" hint="First line is the header: sku,stock. Up to 500 rows.">
        <Textarea
          id="bs-csv"
          required
          rows={6}
          spellCheck={false}
          value={csv}
          onChange={(e) => {
            setCsv(e.target.value);
            setResult(null);
          }}
          placeholder={"sku,stock\nRS-ROBO-001,25\nRS-ART-014,0"}
          className="font-mono text-base"
        />
      </Field>
      <ErrorNote>{error}</ErrorNote>
      <button type="submit" disabled={pending || !csv.trim() || (!!result && !checked && result.dryRun === false)} aria-busy={pending} className={buttonClass(checked ? "primary" : "dark", "md")}>
        {pending ? "Working…" : checked ? `Update ${result.updated} ${result.updated === 1 ? "product" : "products"}` : "Check the changes"}
      </button>
      {result && (
        <div className="space-y-3" role="status">
          <p className="text-sm tabular-nums text-ink">
            <span className="font-semibold">{result.dryRun ? "Nothing was saved." : "Stock updated."}</span> {result.updated} {result.dryRun ? "to change" : "changed"}, {result.unchanged} already correct,{" "}
            {result.errors.length} with problems.{checked ? " Check the list, then press Update." : ""}
          </p>
          {result.changes && result.changes.length > 0 && (
            <div className="max-h-72 overflow-auto rounded-control border border-line">
              <table className="w-full min-w-[20rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th scope="col" className="px-3 py-2 font-semibold">SKU</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">{result.dryRun ? "Now" : "Was"}</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">{result.dryRun ? "Will be" : "Now"}</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {result.changes.map((c) => (
                    <tr key={c.sku}>
                      <td className="px-3 py-2 font-medium text-ink">{c.sku}</td>
                      <td className="px-3 py-2 text-right text-muted">{c.from}</td>
                      <td className="px-3 py-2 text-right text-ink">{c.to}</td>
                      <td className={"px-3 py-2 text-right font-semibold " + (c.to > c.from ? "text-good" : "text-bad")}>{c.to > c.from ? `+${c.to - c.from}` : `−${c.from - c.to}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <RowErrors errors={result.errors} />
        </div>
      )}
    </form>
  );
}
