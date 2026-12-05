import Link from "next/link";
import { ChevronLeft, Search } from "lucide-react";
import { cn } from "@/components/ui/cn";

/**
 * The admin console's shared page furniture: one header, one filter bar, one
 * table style, one empty state. Server components; no client state.
 */

export function AdminPage({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("space-y-5 p-4 sm:p-6", className)}>{children}</div>;
}

export function AdminPageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Where "back" goes, e.g. the list this detail page belongs to. */
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      {back && (
        <Link
          href={back.href}
          className="-ml-1.5 inline-flex min-h-11 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-9"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

const control =
  "h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 sm:h-10 sm:text-sm";

/**
 * A GET form: filters live in the URL, so they survive paging, reload and sharing.
 * Submitting always returns to page 1. `hidden` carries filters set elsewhere (status pills).
 */
export function AdminFilterBar({
  action,
  hidden,
  clearHref,
  filtered,
  children,
}: {
  action: string;
  hidden?: Record<string, string | undefined>;
  clearHref: string;
  /** True when any filter is set: shows "Clear". */
  filtered: boolean;
  children: React.ReactNode;
}) {
  return (
    <form action={action} role="search" className="flex flex-wrap items-end gap-2 rounded-card border border-line bg-surface p-3">
      {Object.entries(hidden ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      {children}
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <button
          type="submit"
          className="inline-flex h-11 flex-1 items-center justify-center rounded-control bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:h-10 sm:flex-none"
        >
          Apply
        </button>
        {filtered && (
          <Link
            href={clearHref}
            className="inline-flex h-11 items-center justify-center rounded-control px-3 text-sm font-semibold text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:h-10"
          >
            Clear
          </Link>
        )}
      </div>
    </form>
  );
}

export function FilterSearch({ name = "q", defaultValue, placeholder, label }: { name?: string; defaultValue?: string; placeholder: string; label: string }) {
  return (
    <label className="relative block w-full min-w-0 sm:w-auto sm:min-w-[240px] sm:flex-1">
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input type="search" name={name} defaultValue={defaultValue} placeholder={placeholder} className={cn(control, "pl-9")} />
    </label>
  );
}

export function FilterSelect({
  name,
  label,
  defaultValue,
  options,
  className,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <label className={cn("block min-w-0 flex-1 basis-[calc(50%-0.25rem)] sm:max-w-[220px] sm:flex-none sm:basis-auto", className)}>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <select name={name} defaultValue={defaultValue ?? ""} className={control}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FilterDate({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string }) {
  return (
    <label className="block min-w-0 flex-1 basis-[calc(50%-0.25rem)] sm:flex-none sm:basis-auto">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <input type="date" name={name} defaultValue={defaultValue ?? ""} className={cn(control, "tabular-nums")} />
    </label>
  );
}

/** Status tabs as links. Each href already carries the other filters. */
export function AdminPills({ label, items }: { label: string; items: { href: string; text: string; active: boolean; count?: number }[] }) {
  return (
    <nav aria-label={label} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
      {items.map((f) => (
        <Link
          key={f.text}
          href={f.href}
          aria-current={f.active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-9 sm:text-[13px]",
            f.active ? "border-ink bg-ink text-white" : "border-line bg-surface text-muted hover:border-ink/40 hover:text-ink"
          )}
        >
          {f.text}
          {f.count !== undefined && <span className={cn("tabular-nums text-xs", f.active ? "text-white/80" : "text-muted")}>{f.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function AdminEmpty({ title, hint, action }: { title: string; hint?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** Section inside a detail page: a titled hairline card. Never nest one inside another. */
export function AdminSection({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-card border border-line bg-surface", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {aside && <div className="text-xs text-muted">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** Table shell and cell classes: the one admin table style. */
export const adminTable = {
  wrap: "overflow-x-auto rounded-card border border-line bg-surface",
  table: "w-full text-left text-sm",
  head: "border-b border-line bg-bg text-xs font-semibold text-muted",
  th: "whitespace-nowrap px-4 py-2.5 font-semibold",
  body: "divide-y divide-line",
  row: "transition-colors hover:bg-bg/60",
  td: "px-4 py-3 align-top",
  num: "px-4 py-3 text-right align-top tabular-nums",
};

/** A label/value pair for detail pages. */
export function AdminFact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-ink">{children}</dd>
    </div>
  );
}

/** A plain-word state chip for rows where no feature-specific pill exists. */
export function AdminChip({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad" | "info"; children: React.ReactNode }) {
  const tones = {
    neutral: "bg-app-canvas text-muted",
    good: "bg-mint text-good",
    warn: "bg-butter text-warn",
    bad: "bg-blush text-bad",
    info: "bg-sky text-ink",
  };
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", tones[tone])}>{children}</span>;
}
