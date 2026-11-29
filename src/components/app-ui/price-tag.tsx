import { cn } from "@/components/ui/cn";
import { formatINR } from "@/core/money";
import { TONE, type AppTone } from "./tone";

const SIZE = {
  sm: "text-ui-body",
  md: "text-ui-title",
  lg: "text-ui-heading",
} as const;

type PriceTagProps = {
  /** Integer paise. */
  paise: number;
  /** Struck-through MRP in paise; shown only when higher than the price. */
  mrpPaise?: number | null;
  /** Short unit, e.g. "per session", "per child", "/month". */
  unit?: string;
  size?: keyof typeof SIZE;
  tone?: AppTone;
  className?: string;
};

/** A price in rupees from integer paise, with an optional MRP and unit. */
export function PriceTag({ paise, mrpPaise, unit, size = "sm", tone = "daily", className }: PriceTagProps) {
  const t = TONE[tone];
  const showMrp = mrpPaise != null && mrpPaise > paise;
  return (
    <p className={cn("flex min-w-0 flex-wrap items-baseline gap-x-1.5", className)}>
      <span className={cn("font-bold tabular-nums", SIZE[size], t.ink)}>{formatINR(paise)}</span>
      {showMrp && (
        <span className={cn("text-ui-caption tabular-nums line-through", t.muted)}>
          <span className="sr-only">MRP </span>
          {formatINR(mrpPaise)}
        </span>
      )}
      {unit && <span className={cn("text-ui-caption", t.muted)}>{unit}</span>}
    </p>
  );
}
