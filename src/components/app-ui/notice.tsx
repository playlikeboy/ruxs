import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

type NoticeKind = "info" | "good" | "warn" | "bad";

const KIND: Record<NoticeKind, { box: string; icon: LucideIcon; ink: string }> = {
  info: { box: "bg-brand-water", icon: Info, ink: "text-[#1F5573]" },
  good: { box: "bg-brand-leaf", icon: CheckCircle2, ink: "text-good" },
  warn: { box: "bg-brand-butter", icon: AlertTriangle, ink: "text-warn" },
  bad: { box: "bg-bad/10", icon: XCircle, ink: "text-bad" },
};

/**
 * An inline message about this screen: cutoff passed, store closed, payment failed.
 * Icon + title + one line + an optional action. Full tint, no side stripe.
 * "bad" announces itself (role=alert); the rest are polite (role=status).
 */
export function Notice({ kind = "info", title, children, action, className }: { kind?: NoticeKind; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  const k = KIND[kind];
  const Icon = k.icon;
  return (
    <div role={kind === "bad" ? "alert" : "status"} className={cn("flex gap-3 rounded-ui-card p-4", k.box, className)}>
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", k.ink)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className={cn("text-ui-body font-semibold", k.ink)}>{title}</p>
        {children && <div className="mt-0.5 text-ui-body text-ink">{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}
