import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

type SectionProps = {
  title: string;
  /** "See all" target. Leave out when everything is already shown. */
  href?: string;
  linkLabel?: string;
  /** Heading id; derived from the title when omitted. Pass one if two sections share a title. */
  id?: string;
  tone?: AppTone;
  /** Visually hide the heading (it stays for screen readers). */
  hideTitle?: boolean;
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

/** A titled block of a screen, with an optional "See all" link. Sections stack with space-y-8. */
export function Section({ title, href, linkLabel = "See all", id, tone = "daily", hideTitle = false, className, children }: SectionProps) {
  const t = TONE[tone];
  const headingId = id ?? slug(title);
  return (
    <section aria-labelledby={headingId} className={cn("space-y-3", className)}>
      <div className={cn("flex min-h-11 items-center justify-between gap-3", hideTitle && !href && "sr-only")}>
        <h2 id={headingId} className={cn("min-w-0 truncate text-[17px] font-semibold leading-tight tracking-[-0.01em]", t.ink, t.heading, hideTitle && "sr-only")}>
          {title}
        </h2>
        {href && (
          <Link
            href={href}
            className={cn("-mr-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-control px-2 text-[15px] font-semibold text-accent hover:underline", t.focus)}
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
