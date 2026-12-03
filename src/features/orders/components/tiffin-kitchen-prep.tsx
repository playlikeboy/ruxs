"use client";

import { UtensilsCrossed, Printer, CheckCircle2, AlertTriangle, ChefHat } from "lucide-react";

interface TiffinKitchenPrepProps {
  storeName: string;
  totalMeals: number;
  confirmedProducts: {
    id: string;
    name: string;
    qty: number;
  }[];
  skipsToday: {
    customerName: string;
    flat: string;
    tower: string;
    society: string;
    productName: string;
  }[];
}

export function TiffinKitchenPrep({
  storeName,
  totalMeals,
  confirmedProducts,
  skipsToday,
}: TiffinKitchenPrepProps) {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="rounded-[18px] border border-line bg-surface p-5 shadow-2xs space-y-4 print:border-none print:bg-white print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-2xs">
            <ChefHat className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Kitchen prep · {storeName}</h2>
            <p className="text-xs text-muted">Head count for the cook and today&apos;s skip list</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          className="flex min-h-10 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-[13px] font-semibold text-ink transition hover:border-accent print:hidden"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Print kitchen sheet</span>
        </button>
      </div>

      {/* Only real counts: diet splits and roti estimates guessed from names were wrong too often. */}
      <p className="text-sm text-muted">
        <span className="text-2xl font-bold tabular-nums text-ink">{totalMeals}</span> {totalMeals === 1 ? "tiffin" : "tiffins"} to pack today
      </p>

      {/* Itemized Prep Breakdown & Skips List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
        {/* Menu Items to Cook */}
        <div className="rounded-[14px] border border-line bg-bg p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-ink">
            <UtensilsCrossed className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Items to cook today</span>
          </div>
          {confirmedProducts.length === 0 ? (
            <p className="text-muted text-xs">No plan meals to cook today.</p>
          ) : (
            <ul className="divide-y divide-line">
              {confirmedProducts.map((p) => (
                <li key={p.id} className="py-2 flex items-center justify-between">
                  <span className="font-medium text-ink">{p.name}</span>
                  <span className="font-mono font-bold text-warn bg-butter px-2 py-0.5 rounded-[6px]">
                    {p.qty} portions
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Skipped Today List */}
        <div className="rounded-[14px] border border-line bg-bg p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-bold text-ink">
              <AlertTriangle className="h-4 w-4 text-warn" aria-hidden="true" />
              <span>Skipped today</span>
            </div>
            <span className="text-[11px] font-mono font-semibold text-muted">
              {skipsToday.length} {skipsToday.length === 1 ? "skip" : "skips"}
            </span>
          </div>

          {skipsToday.length === 0 ? (
            <div className="flex items-center gap-2 text-good py-2">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>No skips today.</span>
            </div>
          ) : (
            <ul className="divide-y divide-line max-h-48 overflow-y-auto">
              {skipsToday.map((s) => (
                <li key={`${s.customerName}-${s.flat}-${s.tower}-${s.productName}`} className="py-1.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-ink">{s.customerName}</p>
                    <p className="text-[10px] text-muted">
                      {s.flat}{s.tower !== "-" ? `, ${s.tower}` : ""} · {s.society}
                    </p>
                  </div>
                  <span className="rounded-full bg-surface border border-line px-2 py-0.5 text-[10px] font-semibold text-muted">
                    Skipped {s.productName}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
