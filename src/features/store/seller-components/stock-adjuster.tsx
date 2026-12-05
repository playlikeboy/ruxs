"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { adjustStock } from "../actions";

/** Restock (+) or correct (±) a product's stock, with a reason that lands in the stock log. */
export function StockAdjuster({ productId, stock }: { productId: string; stock: number }) {
  const router = useRouter();
  const [direction, setDirection] = useState<"add" | "remove">("add");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<"restock" | "adjust">("restock");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const typed = qty.trim();
  const n = /^\d+$/.test(typed) ? Number(typed) : 0;
  const delta = n > 0 ? (direction === "add" ? n : -n) : 0;
  const after = stock + delta;
  const tooMany = after < 0;
  const notWhole = typed !== "" && !/^\d+$/.test(typed);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (notWhole) return setError("Enter a whole number of units");
    if (delta === 0) return setError("Enter how many units to add or remove");
    if (tooMany) return setError(`Only ${stock} in stock, so you can remove at most ${stock}`);
    if (reason === "adjust" && !note.trim()) return setError("Add a short note saying why, so the stock log explains the correction");
    start(async () => {
      const res = await adjustStock({ productId, delta, reason, note: note || undefined });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`Stock is now ${res.stock}`);
      setQty("");
      setNote("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div role="radiogroup" aria-label="Add or remove" className="grid grid-cols-2 gap-2">
        {(["add", "remove"] as const).map((dir) => (
          <button
            key={dir}
            type="button"
            role="radio"
            aria-checked={direction === dir}
            onClick={() => {
              setDirection(dir);
              setReason(dir === "add" ? "restock" : "adjust");
              setError(null);
            }}
            className={
              "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-control border text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
              (direction === dir ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink/30")
            }
          >
            {dir === "add" ? <Plus className="h-4 w-4" aria-hidden="true" /> : <Minus className="h-4 w-4" aria-hidden="true" />}
            {dir === "add" ? "Add" : "Remove"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Units" htmlFor="sa-qty">
          <Input id="sa-qty" inputMode="numeric" type="number" min={1} max={direction === "remove" ? stock : 100000} step={1} value={qty} onChange={(e) => setQty(e.target.value)} className="tabular-nums" />
        </Field>
        <Field label="Reason" htmlFor="sa-reason">
          <Select id="sa-reason" value={reason} onChange={(e) => setReason(e.target.value as "restock" | "adjust")}>
            {direction === "add" && <option value="restock">Restock</option>}
            <option value="adjust">Correction</option>
          </Select>
        </Field>
      </div>
      <Field label={reason === "adjust" ? "Note (needed for a correction)" : "Note"} htmlFor="sa-note" hint={reason === "adjust" ? "Say why, e.g. stock count or damaged in transit." : "Optional, e.g. supplier invoice number."}>
        <Input id="sa-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} list="sa-note-ideas" />
        <datalist id="sa-note-ideas">
          {(reason === "adjust" ? ["Stock count", "Damaged", "Lost or missing", "Sent back to supplier", "Sample or display unit"] : ["Supplier delivery", "Opening stock"]).map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </Field>
      <p className="text-sm text-muted" aria-live="polite">
        {tooMany ? (
          <span className="font-medium text-bad">Only {stock} in stock. You can remove at most {stock}.</span>
        ) : (
          <>
            Stock <span className="font-semibold tabular-nums text-ink">{stock}</span> → <span className="font-semibold tabular-nums text-ink">{after}</span>
            {delta !== 0 && after === 0 ? " (out of stock)" : ""}
          </>
        )}
      </p>
      {error && (
        <p role="alert" className="rounded-[10px] bg-blush px-3 py-2 text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending || delta === 0 || tooMany} aria-busy={pending} className={buttonClass("dark", "md", "w-full")}>
        {pending ? "Updating…" : "Update stock"}
      </button>
    </form>
  );
}
