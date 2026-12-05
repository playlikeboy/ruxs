import type { CsvRowError } from "./csv";

/**
 * What a bulk stock update would do to each row, given the stock on hand.
 * Pure: the check (dry run) uses it as is; the real run applies the same rules
 * under a row lock.
 */
export function planStockChanges(
  mode: "set" | "add",
  rows: { line: number; sku: string; qty: number }[],
  stockBySku: Map<string, number>
): { changes: { sku: string; from: number; to: number }[]; unchanged: number; errors: CsvRowError[] } {
  const changes: { sku: string; from: number; to: number }[] = [];
  const errors: CsvRowError[] = [];
  let unchanged = 0;
  for (const r of rows) {
    const stock = stockBySku.get(r.sku);
    if (stock === undefined) {
      errors.push({ line: r.line, sku: r.sku, message: "No product has this SKU" });
      continue;
    }
    const to = mode === "set" ? r.qty : stock + r.qty;
    if (to < 0) {
      errors.push({ line: r.line, sku: r.sku, message: mode === "set" ? "Stock can't be negative" : `Only ${stock} in stock to remove` });
      continue;
    }
    if (to === stock) unchanged++;
    else changes.push({ sku: r.sku, from: stock, to });
  }
  return { changes, unchanged, errors };
}
