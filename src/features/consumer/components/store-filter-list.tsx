"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, SearchX } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { AppButton } from "@/components/app-ui/button";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { CardList } from "@/components/app-ui/media-card";
import type { StoreCard as StoreCardData } from "@/features/consumer/queries";
import { StoreCard } from "./store-card";

type SortOption = "recommended" | "distance" | "rating" | "price";

const SORT_LABELS: Record<SortOption, string> = {
  recommended: "Recommended",
  distance: "Nearest",
  rating: "Top rated",
  price: "Lowest price",
};

const PAGE = 8;

/** Same shape as the kit's ChipLinks, for toggles that filter in place. */
const chip = (on: boolean) =>
  cn(
    "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-ui-body font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    on ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink/25"
  );

/**
 * Catalog results for stores the server already geofenced: one row of filter
 * chips (the radius chip first, then sort, Open now, Daily plans and, when
 * asked, the categories present), a result count, row cards, and "Show more".
 */
export function StoreFilterList({ stores, leading, showCategories = true }: { stores: StoreCardData[]; leading?: ReactNode; showCategories?: boolean }) {
  const [sort, setSort] = useState<SortOption>("recommended");
  const [category, setCategory] = useState("all");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [onlySubscription, setOnlySubscription] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of stores) s.kinds.forEach((k, i) => map.has(k) || map.set(k, s.kindLabels[i] ?? k));
    return Array.from(map, ([id, label]) => ({ id, label }));
  }, [stores]);

  const list = useMemo(() => {
    const filtered = stores.filter(
      (s) => (category === "all" || s.kinds.includes(category)) && (!onlyOpen || s.acceptingOrders) && (!onlySubscription || s.hasSubscriptions)
    );
    const dist = (s: StoreCardData) => s.distanceKm ?? 999;
    return filtered.sort((a, b) => {
      if (a.inRange !== b.inRange) return a.inRange ? -1 : 1;
      if (sort === "distance") return dist(a) - dist(b);
      if (sort === "price") return a.minPricePaise - b.minPricePaise;
      if (sort === "rating") return (b.rating.average ?? 0) - (a.rating.average ?? 0) || b.rating.count - a.rating.count;
      if (a.acceptingOrders !== b.acceptingOrders) return a.acceptingOrders ? -1 : 1;
      return (b.rating.average ?? 3.5) - (a.rating.average ?? 3.5) || dist(a) - dist(b);
    });
  }, [stores, sort, category, onlyOpen, onlySubscription]);

  const filtering = category !== "all" || onlyOpen || onlySubscription;
  const reset = () => {
    setCategory("all");
    setOnlyOpen(false);
    setOnlySubscription(false);
    setShown(PAGE);
  };
  const pick = (fn: () => void) => () => {
    fn();
    setShown(PAGE);
  };

  return (
    <div>
      <div role="group" aria-label="Filter stores" className="-mx-4 flex items-center gap-2 overflow-x-auto overscroll-x-contain px-4 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {leading}
        <label className="relative inline-flex min-h-11 shrink-0 items-center rounded-full border border-line bg-surface pl-4 pr-9 text-ui-body font-semibold text-ink transition-colors duration-150 hover:border-ink/25 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
          {/* Visible text at chip size; the native select sits invisibly on top at 16px (no iOS zoom). */}
          <span aria-hidden="true" className="whitespace-nowrap">
            {SORT_LABELS[sort]}
          </span>
          <span className="sr-only">Sort stores</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortOption)} className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full bg-transparent text-ui-input opacity-0 outline-none">
            {(Object.keys(SORT_LABELS) as SortOption[]).map((k) => (
              <option key={k} value={k}>
                {SORT_LABELS[k]}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted" aria-hidden="true" />
        </label>
        <button type="button" aria-pressed={onlyOpen} onClick={pick(() => setOnlyOpen(!onlyOpen))} className={chip(onlyOpen)}>
          Open now
        </button>
        <button type="button" aria-pressed={onlySubscription} onClick={pick(() => setOnlySubscription(!onlySubscription))} className={chip(onlySubscription)}>
          Daily plans
        </button>
        {showCategories &&
          categories.length > 1 &&
          categories.map((c) => (
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={pick(() => setCategory(category === c.id ? "all" : c.id))} className={chip(category === c.id)}>
              {c.label}
            </button>
          ))}
      </div>

      <p aria-live="polite" className="pb-3 text-ui-caption text-muted tabular-nums">
        {list.length} {list.length === 1 ? "store" : "stores"}
      </p>

      {list.length === 0 ? (
        <AppEmptyState
          framed
          icon={SearchX}
          title="No stores match"
          body="Clear the filters to see every store near you."
          action={
            <AppButton variant="secondary" onClick={reset}>
              Clear filters
            </AppButton>
          }
        />
      ) : (
        <div className="space-y-4">
          <CardList label="Stores">
            {list.slice(0, shown).map((store) => (
              <li key={store.id}>
                <StoreCard store={store} />
              </li>
            ))}
          </CardList>
          {list.length > shown ? (
            <AppButton variant="secondary" block className="tabular-nums" onClick={() => setShown(shown + PAGE)}>
              Show more ({list.length - shown} left)
            </AppButton>
          ) : (
            filtering && (
              <div className="flex justify-center">
                <AppButton variant="quiet" onClick={reset}>
                  Clear filters
                </AppButton>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
