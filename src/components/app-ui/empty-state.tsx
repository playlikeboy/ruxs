import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  /** One sentence: why it is empty and what to do next. */
  body?: string;
  /** One action: a Link or button styled with actionClass(). */
  action?: ReactNode;
  /** "error" announces itself and tints the icon red. */
  kind?: "empty" | "error";
  /** Draw it as a card. Leave false when it already sits inside a card. */
  framed?: boolean;
  tone?: AppTone;
  className?: string;
};

/** Empty and error states: one icon, a short title, one line, one action. */
export function AppEmptyState({ icon: Icon, title, body, action, kind = "empty", framed = false, tone = "daily", className }: EmptyStateProps) {
  const t = TONE[tone];
  return (
    <div
      role={kind === "error" ? "alert" : undefined}
      className={cn("flex flex-col items-center px-6 py-10 text-center", framed && cn("border", t.radius, t.surface, t.border), className)}
    >
      <span
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full",
          kind === "error" ? "bg-bad/10 text-bad" : tone === "kids" ? "bg-kids-peach/60 text-kids-ink" : "bg-brand-peach text-accent"
        )}
        aria-hidden="true"
      >
        <Icon className="h-6 w-6" />
      </span>
      <h2 className={cn("mt-4 text-[17px] font-semibold leading-tight", t.ink, t.heading)}>{title}</h2>
      {body && <p className={cn("mt-1 max-w-[32ch] text-[15px] leading-snug", t.muted)}>{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
