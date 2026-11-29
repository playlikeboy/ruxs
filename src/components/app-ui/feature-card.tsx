import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/**
 * The one highlight on a Hub: cover art, a headline, one line, one action.
 * Use at most one per screen (it is the screen's single tinted surface).
 */
export function FeatureCard({ cover, title, body, action, tone = "daily", className }: { cover?: ReactNode; title: string; body?: string; action: ReactNode; tone?: AppTone; className?: string }) {
  const t = TONE[tone];
  return (
    <article className={cn("overflow-hidden border", t.radius, t.highlight, "border-transparent", className)}>
      {cover && <div className="h-36 w-full [&>*]:h-full [&>*]:w-full">{cover}</div>}
      <div className="p-4">
        <h2 className={cn("text-ui-heading [text-wrap:balance]", t.ink, t.heading, tone === "kids" && "font-semibold")}>{title}</h2>
        {body && <p className={cn("mt-1 text-ui-body", t.muted)}>{body}</p>}
        <div className="mt-4">{action}</div>
      </div>
    </article>
  );
}

/** A 4-up grid of category shortcuts (CategoryTile). */
export function ShortcutGrid({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <ul role="list" aria-label={label} className={cn("grid grid-cols-4 gap-x-2 gap-y-4", className)}>
      {children}
    </ul>
  );
}
