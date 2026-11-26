"use client";

import { useMemo, useState } from "react";
import type { StoreCard as StoreCardData } from "@/features/consumer/queries";
import { SearchX } from "lucide-react";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { StoreCard } from "./store-card";

type SortOption = "recommended" | "distance" | "rating" | "price";

const SORT_LABELS: Record<SortOption, string> = {
  recommended: "Recommended",
  distance: "Nearest",
  rating: "Top rated",
  price: "Lowest price",
};

const PAGE = 8;

const chip = (on: boolean) =>
  "inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
  (on ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink/30");

/** Filter chips, a sort and "Show more" paging over the stores the server already geofenced. */
export function StoreFilterList({ stores }: { stores: StoreCardData[] }) {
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
    <div className="space-y-5">
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <label className="sr-only" htmlFor="store-sort">Sort stores</label>
        <select
          id="store-sort"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortOption)}
          className="min-h-11 shrink-0 rounded-full border border-line bg-surface px-4 text-base font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {(Object.keys(SORT_LABELS) as SortOption[]).map((k) => (
            <option key={k} value={k}>{SORT_LABELS[k]}</option>
          ))}
        </select>
        <button type="button" aria-pressed={onlyOpen} onClick={pick(() => setOnlyOpen(!onlyOpen))} className={chip(onlyOpen)}>Open now</button>
        <button type="button" aria-pressed={onlySubscription} onClick={pick(() => setOnlySubscription(!onlySubscription))} className={chip(onlySubscription)}>Daily plans</button>
        {categories.length > 1 &&
          categories.map((c) => (
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={pick(() => setCategory(category === c.id ? "all" : c.id))} className={chip(category === c.id)}>
              {c.label}
            </button>
          ))}
      </div>

      {list.length === 0 ? (
        <AppEmptyState
          framed
          icon={SearchX}
          title="No stores match"
          action={
            <button type="button" onClick={reset} className={actionClass("daily", "secondary")}>
              Clear filters
            </button>
          }
        />
      ) : (
        <>
          <p role="status" className="sr-only">
            {list.length} {list.length === 1 ? "store" : "stores"}
          </p>
          <ul role="list" className="space-y-5">
            {list.slice(0, shown).map((store) => (
              <li key={store.id}>
                <StoreCard store={store} />
              </li>
            ))}
          </ul>
          {list.length > shown ? (
            <button
              type="button"
              onClick={() => setShown(shown + PAGE)}
              className={actionClass("daily", "secondary", "w-full tabular-nums")}
            >
              Show more ({list.length - shown} left)
            </button>
          ) : (
            filtering && (
              <button type="button" onClick={reset} className="mx-auto flex min-h-11 items-center rounded-control px-3 text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                Clear filters
              </button>
            )
          )}
        </>
      )}
    </div>
  );
}
