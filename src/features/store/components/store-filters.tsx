import Link from "next/link";
import {
  Baby,
  Blocks,
  BookOpen,
  Bot,
  Brush,
  Code,
  Cpu,
  Dices,
  FlaskConical,
  Gift,
  Music,
  Package,
  Palette,
  PencilRuler,
  Puzzle,
  Rocket,
  Scissors,
  Shapes,
  Sparkles,
  Telescope,
  Volleyball,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui/cn";
import { STORE_AGE_BANDS, type StoreAgeBandId } from "@/core/store";
import type { StoreCategory, StoreSort } from "@/features/store/types";

/** Lucide icons a store category may name (admin sets the name). Unknown names fall back to Package. */
const ICONS: Record<string, LucideIcon> = {
  Baby,
  Blocks,
  BookOpen,
  Bot,
  Brush,
  Code,
  Cpu,
  Dices,
  FlaskConical,
  Gift,
  Music,
  Package,
  Palette,
  PencilRuler,
  Puzzle,
  Rocket,
  Scissors,
  Shapes,
  Sparkles,
  Telescope,
  Volleyball,
  Wrench,
};

export function StoreCategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Package;
  return <Icon className={className} aria-hidden="true" />;
}

const chip =
  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink";
const chipOn = "border-kids-ink bg-kids-ink text-white";
const chipOff = "border-kids-ink/15 bg-white text-kids-ink hover:border-kids-ink/40";

function withParams(path: string, params: Record<string, string | null | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/** One horizontal row of category chips (text only). Empty categories are hidden. */
export function StoreCategoryChips({ categories, active, age }: { categories: StoreCategory[]; active: string | null; age: StoreAgeBandId | null }) {
  const shown = categories.filter((c) => c.productCount > 0 || c.id === active);
  if (shown.length === 0) return null;
  return (
    <nav aria-label="Store categories" className="-mx-4">
      <ul role="list" className="flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <li>
          <Link href={withParams("/app/kids/shop", { age })} aria-current={active === null ? "page" : undefined} className={cn(chip, active === null ? chipOn : chipOff)}>
            All
          </Link>
        </li>
        {shown.map((c) => (
          <li key={c.id}>
            <Link
              href={withParams(`/app/kids/shop/${c.id}`, { age })}
              aria-current={active === c.id ? "page" : undefined}
              className={cn(chip, active === c.id ? chipOn : chipOff)}
            >
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Age bands as one segmented row ("All", 0–3 … 12+), styled like LinkTabs.
 * Each option is a plain link, so it works before JavaScript loads.
 */
export function StoreAgeFilter({
  basePath,
  age,
  sort,
  defaultSort = "featured",
}: {
  basePath: string;
  age: StoreAgeBandId | null;
  sort?: StoreSort | "curated";
  /** The sort a page uses with no `?sort=` (collections use "curated"). */
  defaultSort?: StoreSort | "curated";
}) {
  const keepSort = sort && sort !== defaultSort ? sort : null;
  const options = [{ id: null, label: "All" }, ...STORE_AGE_BANDS.map((b) => ({ id: b.id, label: b.label.replace(/\s*yrs?$/i, "") }))];
  return (
    <nav aria-label="Age">
      <ul role="list" className="flex gap-1 rounded-control bg-kids-ink/[0.06] p-1">
        {options.map((o) => {
          const on = age === o.id;
          return (
            <li key={o.id ?? "all"} className="min-w-0 flex-1">
              <Link
                href={withParams(basePath, { age: o.id, sort: keepSort })}
                aria-current={on ? "true" : undefined}
                scroll={false}
                className={cn(
                  "flex min-h-11 items-center justify-center whitespace-nowrap rounded-[10px] px-1 text-[15px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink",
                  on ? "bg-white text-kids-ink shadow-[0_1px_2px_rgba(32,36,31,0.08)]" : "text-kids-ink/75 hover:text-kids-ink"
                )}
              >
                {o.id ? (
                  <>
                    <span className="sr-only">Ages </span>
                    {o.label}
                    <span className="sr-only"> years</span>
                  </>
                ) : (
                  <>
                    {o.label}
                    <span className="sr-only"> ages</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const SORTS: { id: StoreSort | "curated"; label: string }[] = [
  { id: "curated", label: "Our picks" },
  { id: "featured", label: "Featured" },
  { id: "new", label: "Newest" },
  { id: "price_asc", label: "Price: low to high" },
  { id: "price_desc", label: "Price: high to low" },
];

/** Sort as one row of plain links, so it works before any JavaScript loads. */
export function StoreSortLinks({
  basePath,
  age,
  sort,
  defaultSort = "featured",
}: {
  basePath: string;
  age: StoreAgeBandId | null;
  sort: StoreSort | "curated";
  /** "curated" (collections) adds "Our picks" first and makes it the default. */
  defaultSort?: StoreSort | "curated";
}) {
  const sorts = SORTS.filter((s) => s.id !== "curated" || defaultSort === "curated");
  return (
    <nav aria-label="Sort products" className="-mx-4">
      <ul role="list" className="flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sorts.map((s) => (
          <li key={s.id}>
            <Link
              href={withParams(basePath, { age, sort: s.id === defaultSort ? null : s.id })}
              aria-current={sort === s.id ? "true" : undefined}
              scroll={false}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink",
                sort === s.id ? "bg-kids-ink/10 text-kids-ink" : "text-kids-ink/75 hover:text-kids-ink"
              )}
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Closed-store notice: one plain line, because it blocks ordering. */
export function StoreClosedNotice({ message }: { message: string | null }) {
  return (
    <p role="status" className="text-[15px] font-medium text-warn">
      {message || "The RUXs Store is not taking orders right now. You can still browse."}
    </p>
  );
}
