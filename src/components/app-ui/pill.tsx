import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export type PillTone = "neutral" | "good" | "warn" | "bad" | "info" | "accent";

const TONE: Record<PillTone, string> = {
  neutral: "bg-app-canvas text-ink",
  good: "bg-brand-leaf text-good",
  warn: "bg-brand-butter text-warn",
  bad: "bg-bad/10 text-bad",
  info: "bg-brand-water text-ink",
  accent: "bg-brand-peach text-accent",
};

/**
 * A compact state: always a word, coloured by meaning. One per card at most.
 * Never put an emoji in it; a Lucide icon (h-3.5 w-3.5, aria-hidden) is allowed.
 */
export function Pill({ tone = "neutral", children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[13px] font-semibold leading-5", TONE[tone], className)}>
      {children}
    </span>
  );
}
