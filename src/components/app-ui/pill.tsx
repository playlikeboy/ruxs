import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export type PillTone = "neutral" | "good" | "warn" | "bad" | "info" | "accent";

const TONE: Record<PillTone, { chip: string; dot: string }> = {
  neutral: { chip: "bg-sunken text-ink", dot: "bg-muted" },
  good: { chip: "bg-brand-leaf text-good", dot: "bg-good" },
  warn: { chip: "bg-brand-butter text-warn", dot: "bg-warn" },
  bad: { chip: "bg-bad/10 text-bad", dot: "bg-bad" },
  info: { chip: "bg-brand-water text-[#1F5573]", dot: "bg-[#1F5573]" },
  accent: { chip: "bg-brand-peach text-accent", dot: "bg-accent" },
};

/**
 * A compact state: always a word, coloured by meaning. One per card at most.
 * `dot` adds a 6px status dot; `icon` a 14px Lucide icon. Never an emoji.
 */
export function Pill({ tone = "neutral", dot = false, icon: Icon, children, className }: { tone?: PillTone; dot?: boolean; icon?: LucideIcon; children: ReactNode; className?: string }) {
  const t = TONE[tone];
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-ui-caption font-semibold", t.chip, className)}>
      {dot && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", t.dot)} aria-hidden="true" />}
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {/* One text box, so mixed children ("<n> seats left") never pick up the icon gap. */}
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}
