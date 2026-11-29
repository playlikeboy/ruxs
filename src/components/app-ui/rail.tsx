import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

const WIDTH = {
  /** Product tiles and topics: two and a peek at 390px. */
  sm: "w-[152px]",
  /** Class and store cards: one and a generous peek. */
  md: "w-[232px]",
  /** Feature cards. */
  lg: "w-[300px]",
} as const;

export type RailWidth = keyof typeof WIDTH;

/**
 * Horizontal scroller with snap and a peek of the next card. Server-safe (no JS).
 * Place it inside the 16px gutter: it bleeds to the screen edges with -mx-4 and
 * keeps the first card aligned to the gutter. Children must be <RailItem>s.
 */
export function Rail({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <ul
      role="list"
      aria-label={label}
      className={cn(
        "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      {children}
    </ul>
  );
}

export function RailItem({ width = "md", children, className }: { width?: RailWidth; children: ReactNode; className?: string }) {
  return <li className={cn("shrink-0 snap-start", WIDTH[width], className)}>{children}</li>;
}
