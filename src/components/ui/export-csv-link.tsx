import { Download } from "lucide-react";
import { buttonClass } from "./button";
import { cn } from "./cn";

type Param = string | number | boolean | null | undefined;

/**
 * The export URL for a list: its export route plus the filters in force.
 * Blank filters and the page number are left out, so the file always holds
 * the whole filtered list, not the page on screen.
 */
export function exportCsvHref(route: string, filters: Record<string, Param> | URLSearchParams = {}): string {
  const out = new URLSearchParams();
  const entries = filters instanceof URLSearchParams ? [...filters.entries()] : Object.entries(filters);
  for (const [key, value] of entries) {
    if (key === "page" || value == null || value === false || value === "") continue;
    out.set(key, String(value));
  }
  const qs = out.toString();
  return qs ? `${route}?${qs}` : route;
}

/**
 * Downloads the whole filtered list as a CSV made on the server. A plain
 * link: no script, and the server's Content-Disposition names the file. It
 * deliberately has no `download` attribute, so an expired session lands on
 * the sign-in page instead of saving that page as a .csv.
 */
export function ExportCsvLink({
  href,
  count,
  label = "Export CSV",
  size = "md",
  className,
}: {
  href: string;
  /** Rows the file will hold, when the page already knows it. */
  count?: number;
  label?: string;
  /** "sm" only where it sits in a row of other small header buttons. */
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <a href={href} rel="nofollow" className={cn(buttonClass("secondary", size), "print:hidden", className)}>
      <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
      {count != null && (
        <span className="font-normal tabular-nums text-muted">
          ({count.toLocaleString("en-IN")}
          <span className="sr-only"> {count === 1 ? "row" : "rows"}</span>)
        </span>
      )}
    </a>
  );
}
