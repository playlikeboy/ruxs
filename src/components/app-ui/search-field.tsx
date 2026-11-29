import { Search } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/**
 * A GET search form (works without JS): magnifier, 16px input, 48px tall.
 * The field submits on Enter; there is no separate button.
 */
export function SearchField({
  action,
  name = "q",
  label,
  placeholder,
  defaultValue,
  tone = "daily",
  className,
}: {
  action: string;
  name?: string;
  /** Accessible name, e.g. "Search classes". */
  label: string;
  placeholder?: string;
  defaultValue?: string;
  tone?: AppTone;
  className?: string;
}) {
  const t = TONE[tone];
  const id = `search-${name}-${action.replace(/[^a-z0-9]+/gi, "-")}`;
  return (
    <form action={action} role="search" className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search className={cn("pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2", t.muted)} aria-hidden="true" />
      <input
        id={id}
        name={name}
        type="search"
        enterKeyHint="search"
        defaultValue={defaultValue}
        placeholder={placeholder}
        className={cn(
          "block min-h-12 w-full min-w-0 border pl-12 pr-4 text-ui-input transition-colors duration-150",
          tone === "kids" ? "rounded-full placeholder:text-kids-muted focus:border-kids-ink" : "rounded-ui-control placeholder:text-muted focus:border-ink",
          t.surface,
          t.border,
          t.ink,
          t.focus
        )}
      />
    </form>
  );
}
