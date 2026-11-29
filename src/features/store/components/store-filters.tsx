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
import { ChipLinks } from "@/components/app-ui/chip-links";
import { Notice } from "@/components/app-ui/notice";
import { TONE } from "@/components/app-ui/tone";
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

const t = TONE.kids;

function withParams(path: string, params: Record<string, string | null | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/** One horizontal row of category chips. Empty categories are hidden. */
export function StoreCategoryChips({ categories, active, age }: { categories: StoreCategory[]; active: string | null; age: StoreAgeBandId | null }) {
  const shown = categories.filter((c) => c.productCount > 0 || c.id === active);
  if (shown.length === 0) return null;
  return (
    <ChipLinks
      label="Store categories"
      tone="kids"
      active={active ?? "all"}
      items={[
        { key: "all", label: "All", href: withParams("/app/kids/shop", { age }) },
        ...shown.map((c) => ({ key: c.id, label: c.name, href: withParams(`/app/kids/shop/${c.id}`, { age }) })),
      ]}
    />
  );
}

/**
 * The Store's age picker: five equal buttons (0–3 … 12+), shaped like the kit's
 * AgeLinks (which only knows the class brackets, not the Store's bands).
 * Tapping the chosen band again clears it. Plain links, so they work before JS.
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
  return (
    <nav aria-label="Age">
      <ul role="list" className="grid grid-cols-5 gap-2">
        {STORE_AGE_BANDS.map((b) => {
          const on = age === b.id;
          return (
            <li key={b.id}>
              <Link
                href={withParams(basePath, { age: on ? null : b.id, sort: keepSort })}
                aria-current={on ? "true" : undefined}
                scroll={false}
                className={cn(
                  "flex min-h-12 items-center justify-center rounded-ui-kids border text-ui-title font-semibold tabular-nums transition-colors duration-150",
                  t.focus,
                  on ? t.selected : cn(t.surface, t.border, t.ink, t.hoverBorder)
                )}
              >
                <span className="sr-only">Ages </span>
                {b.label.replace(/\s*yrs?$/i, "")}
                <span className="sr-only"> years{on ? ", tap to show all ages" : ""}</span>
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

/** Sort as one quiet row of plain links (lighter than the category chips above it). */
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
      <ul role="list" className="flex items-center gap-1 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <li className={cn("shrink-0 pr-1 text-ui-caption", t.muted)} aria-hidden="true">
          Sort
        </li>
        {sorts.map((s) => {
          const on = sort === s.id;
          return (
            <li key={s.id} className="shrink-0">
              <Link
                href={withParams(basePath, { age, sort: s.id === defaultSort ? null : s.id })}
                aria-current={on ? "true" : undefined}
                scroll={false}
                className={cn(
                  "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-ui-body transition-colors duration-150",
                  t.focus,
                  on ? cn("font-semibold", t.sunken, t.ink) : cn(t.muted, t.hoverInk)
                )}
              >
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Closed-store notice: browsing works, ordering does not. */
export function StoreClosedNotice({ message }: { message: string | null }) {
  return (
    <Notice kind="warn" title="Not taking orders right now">
      {message || "You can still browse and save products for later."}
    </Notice>
  );
}
