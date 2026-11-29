import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { KIDS_AGE_BRACKETS } from "@/core/kids";
import { TONE, type AppTone } from "./tone";

/** "3–5 yrs" -> "3–5"; the section title already says these are ages. */
function short(label: string): string {
  return label.replace(/\s*yrs?$/i, "");
}

type AgeLinksProps = {
  /** List the links point at; `?age=<bracket id>` is appended. */
  basePath?: string;
  /** Highlights a bracket when this list is already filtered. */
  active?: string;
  tone?: AppTone;
  className?: string;
};

/**
 * The age picker: four equal links (3–5, 6–8, 9–12, 13+), numbers only.
 * Used on Explore and the Kids hub; each opens classes for that age.
 */
export function AgeLinks({ basePath = "/app/kids/activities", active, tone = "kids", className }: AgeLinksProps) {
  const t = TONE[tone];
  const brackets = KIDS_AGE_BRACKETS.filter((b) => b.id !== "all");
  return (
    <ul role="list" className={cn("grid grid-cols-4 gap-2", className)}>
      {brackets.map((b) => {
        const on = active === b.id;
        return (
          <li key={b.id}>
            <Link
              href={`${basePath}?age=${encodeURIComponent(b.id)}`}
              aria-current={on ? "true" : undefined}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center border text-ui-title font-semibold tabular-nums transition-colors duration-150",
                tone === "kids" ? "rounded-ui-kids" : "rounded-ui-control",
                t.focus,
                on ? t.selected : cn(t.surface, t.border, t.ink, t.hoverBorder)
              )}
            >
              <span className="sr-only">Ages </span>
              {short(b.label)}
              <span className="sr-only"> years</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
