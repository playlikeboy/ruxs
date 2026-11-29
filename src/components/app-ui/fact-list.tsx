import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { formatINR } from "@/core/money";
import { TONE, type AppTone } from "./tone";

/**
 * Key facts on a Detail screen (Ages, Duration, Where, When): icon, label, value.
 * Two columns at 390px; values wrap rather than truncate.
 */
export function FactList({ items, tone = "daily", className }: { items: { icon: LucideIcon; label: string; value: ReactNode }[]; tone?: AppTone; className?: string }) {
  const t = TONE[tone];
  return (
    <dl className={cn("grid grid-cols-2 gap-x-3 gap-y-4 border p-4", t.radius, t.surface, t.border, className)}>
      {items.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex min-w-0 gap-2.5">
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-ui-control", t.iconWell)} aria-hidden="true">
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <dt className={cn("text-ui-caption", t.muted)}>{label}</dt>
            <dd className={cn("text-ui-body font-semibold [overflow-wrap:anywhere]", t.ink)}>{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

type SummaryLine = {
  label: string;
  /** Integer paise. Negative for discounts. */
  paise: number;
  /** "Free" instead of ₹0 (delivery). */
  freeLabel?: string;
};

/**
 * The money summary of a Checkout or receipt: lines, a hairline, the total.
 * All amounts are integer paise and tabular.
 */
export function SummaryList({ lines, totalLabel = "Total", totalPaise, note, tone = "daily", className }: { lines: SummaryLine[]; totalLabel?: string; totalPaise: number; note?: string; tone?: AppTone; className?: string }) {
  const t = TONE[tone];
  return (
    <div className={cn("border p-4", t.radius, t.surface, t.border, className)}>
      <dl className="space-y-2">
        {lines.map((l) => (
          <div key={l.label} className="flex items-baseline justify-between gap-3 text-ui-body">
            <dt className={t.muted}>{l.label}</dt>
            <dd className={cn("tabular-nums", l.paise < 0 ? "text-good" : t.ink)}>
              {l.paise === 0 && l.freeLabel ? l.freeLabel : l.paise < 0 ? `− ${formatINR(-l.paise)}` : formatINR(l.paise)}
            </dd>
          </div>
        ))}
        <div className={cn("flex items-baseline justify-between gap-3 border-t pt-3", t.border)}>
          <dt className={cn("text-ui-body font-semibold", t.ink)}>{totalLabel}</dt>
          <dd className={cn("text-ui-title font-bold tabular-nums", t.ink)}>{formatINR(totalPaise)}</dd>
        </div>
      </dl>
      {note && <p className={cn("mt-3 text-ui-caption", t.muted)}>{note}</p>}
    </div>
  );
}
