import { describe, expect, test } from "bun:test";
import { planStockChanges } from "./stock-plan";

const stock = new Map([
  ["A", 5],
  ["B", 0],
  ["C", 12],
]);

describe("planStockChanges", () => {
  test("set: makes stock exactly the number, skips rows already right", () => {
    const plan = planStockChanges("set", [{ line: 2, sku: "A", qty: 9 }, { line: 3, sku: "B", qty: 0 }, { line: 4, sku: "C", qty: 0 }], stock);
    expect(plan.changes).toEqual([{ sku: "A", from: 5, to: 9 }, { sku: "C", from: 12, to: 0 }]);
    expect(plan.unchanged).toBe(1);
    expect(plan.errors).toEqual([]);
  });

  test("add: adds or removes, never below zero", () => {
    const plan = planStockChanges("add", [{ line: 2, sku: "A", qty: -5 }, { line: 3, sku: "B", qty: -1 }, { line: 4, sku: "C", qty: 3 }, { line: 5, sku: "A", qty: 0 }], stock);
    expect(plan.changes).toEqual([{ sku: "A", from: 5, to: 0 }, { sku: "C", from: 12, to: 15 }]);
    expect(plan.unchanged).toBe(1);
    expect(plan.errors).toEqual([{ line: 3, sku: "B", message: "Only 0 in stock to remove" }]);
  });

  test("unknown SKUs and negative counts are reported with their line", () => {
    const plan = planStockChanges("set", [{ line: 2, sku: "NOPE", qty: 4 }, { line: 3, sku: "A", qty: -2 }], stock);
    expect(plan.changes).toEqual([]);
    expect(plan.errors.map((e) => e.line)).toEqual([2, 3]);
    expect(plan.errors[0]!.message).toContain("No product");
    expect(plan.errors[1]!.message).toContain("negative");
  });
});
