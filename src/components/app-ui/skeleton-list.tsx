import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type SkeletonListProps = {
  /** "list": ListGroup rows. "rail": a row of cards. "grid": two-column product grid. */
  variant?: "list" | "rail" | "grid";
  count?: number;
  /** What is loading, for screen readers, e.g. "Loading classes". */
  label?: string;
  tone?: AppTone;
  className?: string;
};

/** Loading placeholder shaped like the content it replaces. Respects reduced motion. */
export function SkeletonList({ variant = "list", count = 4, label = "Loading", tone = "daily", className }: SkeletonListProps) {
  const t = TONE[tone];
  const block = t.skeleton;
  const items = Array.from({ length: count }, (_, i) => i);

  return (
    <div role="status" aria-busy="true" aria-label={label} className={cn("animate-pulse motion-reduce:animate-none", className)}>
      <span className="sr-only">{label}</span>
      {variant === "list" && (
        <div className={cn("divide-y overflow-hidden border", t.radius, t.surface, t.border, t.divide)}>
          {items.map((i) => (
            <div key={i} className="flex min-h-14 items-center gap-3 px-4 py-3">
              <div className={cn("h-10 w-10 shrink-0 rounded-control", block)} />
              <div className="flex-1 space-y-2">
                <div className={cn("h-3.5 w-3/5 rounded", block)} />
                <div className={cn("h-3 w-2/5 rounded", block)} />
              </div>
            </div>
          ))}
        </div>
      )}
      {variant === "rail" && (
        <div className="-mx-4 flex gap-3 overflow-hidden px-4">
          {items.map((i) => (
            <div key={i} className={cn("w-[200px] shrink-0 overflow-hidden border", t.radius, t.surface, t.border)}>
              <div className={cn("aspect-[16/10]", block)} />
              <div className="space-y-2 p-3">
                <div className={cn("h-3.5 w-4/5 rounded", block)} />
                <div className={cn("h-3 w-1/2 rounded", block)} />
              </div>
            </div>
          ))}
        </div>
      )}
      {variant === "grid" && (
        <div className="grid grid-cols-2 gap-3">
          {items.map((i) => (
            <div key={i} className={cn("overflow-hidden border", t.radius, t.surface, t.border)}>
              <div className={cn("aspect-square", block)} />
              <div className="space-y-2 p-3">
                <div className={cn("h-3.5 w-4/5 rounded", block)} />
                <div className={cn("h-3.5 w-1/3 rounded", block)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
