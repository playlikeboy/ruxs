import Link from "next/link";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { GRANULARITIES, RANGE_LABELS, RANGE_PRESETS, periodLabel, type Granularity } from "@/core/analytics";
import { withParams, type CommonFilters, type SearchParams } from "../filters";

export interface FilterField {
  name: string;
  label: string;
  value?: string;
  options: { value: string; label: string }[];
  /** A long list becomes a type-to-search box. */
  search?: boolean;
}

const GRAIN_LABELS: Record<Granularity, string> = { day: "Day", week: "Week", month: "Month" };

const control =
  "h-11 w-full min-w-0 rounded-control border border-line bg-surface px-3 text-base text-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-sm";
const chip =
  "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-9";

/**
 * One filter row above everything it scopes. Presets and the comparison
 * toggle are links; the rest is a plain GET form inside <details>, so the
 * whole bar works without script and every view is a shareable URL.
 */
export function AnalyticsFilterBar({
  basePath,
  sp,
  keys,
  filters,
  split,
  splitOptions,
  fields,
}: {
  basePath: string;
  sp: SearchParams;
  keys: readonly string[];
  filters: CommonFilters;
  split: string;
  splitOptions: { value: string; label: string }[];
  fields: FilterField[];
}) {
  const href = (changes: Record<string, string | undefined>) => basePath + withParams(sp, changes, keys);
  const active = fields.filter((f) => f.value);
  const custom = filters.range === "custom";

  return (
    <div className="space-y-3 print:hidden">
      <nav aria-label="Date range" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {RANGE_PRESETS.filter((r) => r !== "custom").map((r) => {
          const on = filters.range === r;
          return (
            <Link key={r} href={href({ range: r })} aria-current={on ? "true" : undefined} className={`${chip} ${on ? "border-ink bg-ink text-white" : "border-line bg-surface text-muted hover:border-ink/40 hover:text-ink"}`}>
              {RANGE_LABELS[r]}
            </Link>
          );
        })}
        {custom && (
          <span aria-current="true" className={`${chip} border-ink bg-ink text-white`}>
            Custom
          </span>
        )}
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-ink">
          <span className="font-semibold">{periodLabel(filters.period)}</span>
          <span className="text-muted">
            {" "}
            · India time · by {GRAIN_LABELS[filters.granularity].toLowerCase()}
            {filters.previous ? ` · compared with ${periodLabel(filters.previous)}` : ""}
          </span>
        </p>
        <Link
          href={href({ cmp: filters.compare ? "0" : undefined })}
          className="inline-flex min-h-11 items-center gap-2 rounded-control text-[13px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-9"
        >
          <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-[6px] border ${filters.compare ? "border-brand-deep bg-brand-deep text-white" : "border-muted/60 bg-surface"}`}>
            {filters.compare && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
          </span>
          Compare with previous period
          <span className="sr-only">{filters.compare ? "(on, select to turn off)" : "(off, select to turn on)"}</span>
        </Link>
      </div>

      <details className="group rounded-card border border-line bg-surface" open={active.length > 0 || custom}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-muted" aria-hidden="true" />
            Filters
            {active.length > 0 && <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{active.length}</span>}
          </span>
          <span className="text-xs font-medium text-muted">
            <span className="group-open:hidden">Show</span>
            <span className="hidden group-open:inline">Hide</span>
          </span>
        </summary>
        <form method="get" action={basePath} className="border-t border-line p-4">
          {!custom && <input type="hidden" name="range" value={filters.range} />}
          {!filters.compare && <input type="hidden" name="cmp" value="0" />}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs font-medium text-muted">
              From (custom range)
              <input type="date" name="from" defaultValue={custom ? filters.period.from : ""} className={`mt-1 ${control}`} />
            </label>
            <label className="block text-xs font-medium text-muted">
              To
              <input type="date" name="to" defaultValue={custom ? filters.period.to : ""} className={`mt-1 ${control}`} />
            </label>
            <label className="block text-xs font-medium text-muted">
              Group by
              <select name="g" defaultValue={filters.askedGranularity ?? ""} className={`mt-1 ${control}`}>
                <option value="">Automatic</option>
                {GRANULARITIES.map((g) => (
                  <option key={g} value={g}>
                    {GRAIN_LABELS[g]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-muted">
              Split charts by
              <select name="split" defaultValue={split} className={`mt-1 ${control}`}>
                {splitOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {fields.map((f) => (
              <label key={f.name} className="block text-xs font-medium text-muted">
                {f.label}
                {f.search ? (
                  <>
                    <input name={f.name} list={`an-${f.name}`} defaultValue={f.value ?? ""} placeholder="Type to search" autoComplete="off" className={`mt-1 ${control}`} />
                    <datalist id={`an-${f.name}`}>
                      {f.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </datalist>
                  </>
                ) : (
                  <select name={f.name} defaultValue={f.value ?? ""} className={`mt-1 ${control}`}>
                    <option value="">All</option>
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-control bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Apply filters
            </button>
            <Link
              href={basePath}
              className="inline-flex min-h-11 items-center rounded-control border border-line px-4 text-sm font-semibold text-ink hover:border-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Reset
            </Link>
            <p className="text-xs text-muted">Custom ranges cover up to two years.</p>
          </div>
        </form>
      </details>

      {active.length > 0 && (
        <ul aria-label="Active filters" className="flex flex-wrap gap-2">
          {active.map((f) => {
            const label = f.options.find((o) => o.value === f.value)?.label ?? f.value;
            return (
              <li key={f.name}>
                <Link href={href({ [f.name]: undefined })} className={`${chip} border-line bg-surface text-ink hover:border-ink/40`}>
                  <span className="font-normal text-muted">{f.label}:</span> {label}
                  <X className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  <span className="sr-only">Remove filter</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
