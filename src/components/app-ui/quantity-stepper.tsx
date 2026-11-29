"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type QuantityStepperProps = {
  value: number;
  onChange: (next: number) => void;
  /** Item name, for the buttons' accessible names ("Remove one Veg thali"). */
  label: string;
  min?: number;
  max?: number;
  /** At `min` the minus becomes a bin that calls onChange(min - 1); set false to stop at min. */
  removable?: boolean;
  disabled?: boolean;
  tone?: AppTone;
  className?: string;
};

/** − 2 + with 44px buttons. The count is announced politely when it changes. */
export function QuantityStepper({ value, onChange, label, min = 1, max = 99, removable = true, disabled, tone = "daily", className }: QuantityStepperProps) {
  const t = TONE[tone];
  const atMin = value <= min;
  const showBin = removable && atMin;
  const btn = cn("flex h-11 w-11 items-center justify-center transition-colors duration-150 disabled:opacity-40", t.ink, t.hover, t.focusInset);
  return (
    <div className={cn("inline-flex items-center overflow-hidden rounded-full border", t.surface, t.border, className)}>
      <button
        type="button"
        className={btn}
        disabled={disabled || (atMin && !removable)}
        onClick={() => onChange(value - 1)}
        aria-label={showBin ? `Remove ${label}` : `One less ${label}`}
      >
        {showBin ? <Trash2 className="h-4 w-4" aria-hidden="true" /> : <Minus className="h-4 w-4" aria-hidden="true" />}
      </button>
      <span aria-live="polite" className={cn("min-w-8 text-center text-ui-body font-bold tabular-nums", t.ink)}>
        <span className="sr-only">{label}: </span>
        {value}
      </span>
      <button type="button" className={btn} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label={`One more ${label}`}>
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
