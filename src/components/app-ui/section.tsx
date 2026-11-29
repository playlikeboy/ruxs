import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type SectionProps = {
  title: string;
  /** One short line under the title. Use rarely: the content should explain itself. */
  lead?: string;
  /** "See all" target. Leave out when everything is already shown. */
  href?: string;
  linkLabel?: string;
  /** Heading id; derived from the title when omitted. Pass one if two sections share a title. */
  id?: string;
  tone?: AppTone;
  /** Visually hide the heading (it stays for screen readers). */
  hideTitle?: boolean;
  /** h2 by default; h3 for a group inside a section. */
  level?: 2 | 3;
  className?: string;
  children: ReactNode;
};

function slug(text: string): string {
  return (
    "sec-" +
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

/**
 * A titled block of a screen with an optional "See all" link.
 * Rhythm: sections stack 32px apart (the templates' ScreenBody does this);
 * the heading sits 12px above its content.
 */
export function Section({ title, lead, href, linkLabel = "See all", id, tone = "daily", hideTitle = false, level = 2, className, children }: SectionProps) {
  const t = TONE[tone];
  const headingId = id ?? slug(title);
  const H = level === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={headingId} className={cn("space-y-3", className)}>
      <div className={cn("flex min-h-11 items-center justify-between gap-3", hideTitle && !href && "sr-only")}>
        <div className="min-w-0">
          <H
            id={headingId}
            className={cn(
              "truncate",
              level === 2 ? "text-ui-title" : "text-ui-body font-semibold",
              t.ink,
              t.heading,
              tone === "kids" && level === 2 && "text-[19px] leading-6",
              hideTitle && "sr-only"
            )}
          >
            {title}
          </H>
          {lead && !hideTitle && <p className={cn("text-ui-caption", t.muted)}>{lead}</p>}
        </div>
        {href && (
          <Link
            href={href}
            className={cn("-mr-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-ui-control px-2 text-ui-body font-semibold hover:underline underline-offset-4", t.link, t.focus)}
          >
            {linkLabel}
            <span className="sr-only"> {title}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
