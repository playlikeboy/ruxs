"use client";

import { useMemo, useState } from "react";
import { Search, SearchX, SlidersHorizontal } from "lucide-react";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { cn } from "@/components/ui/cn";
import {
  filterKidsActivities,
  KIDS_AGE_BRACKETS,
  KIDS_FORMATS,
  type KidsAgeBracketId,
  type KidsCategoryId,
  type KidsFormat,
} from "@/core/kids";
import { KidsCategoryStrip } from "./kids-category-strip";
import { KidsActivityCard } from "./kids-activity-card";
import type { KidsActivityItem } from "../types";

const FORMATS: KidsFormat[] = ["studio", "home_visit", "online_live"];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink",
        active ? "border-kids-ink bg-kids-ink text-white" : "border-kids-ink/15 bg-white text-kids-ink hover:border-kids-ink/40"
      )}
    >
      {children}
    </button>
  );
}

/** Search, one row of topics, and age/format tucked behind Filters. */
export function KidsActivitiesView({
  initialActivities,
  initialQuery = "",
  initialAge = "all",
  initialTopic = "all",
}: {
  initialActivities: KidsActivityItem[];
  initialQuery?: string;
  initialAge?: KidsAgeBracketId;
  initialTopic?: KidsCategoryId;
}) {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [ageBracket, setAgeBracket] = useState<KidsAgeBracketId>(initialAge);
  const [category, setCategory] = useState<KidsCategoryId>(initialTopic);
  const [format, setFormat] = useState<KidsFormat>("all");
  const [showFilters, setShowFilters] = useState(initialAge !== "all");

  const filtered = useMemo(
    () =>
      filterKidsActivities(
        initialActivities.map((act) => ({ ...act, minAge: act.ageMin, maxAge: act.ageMax })),
        { ageBracket, category, format, searchQuery }
      ),
    [initialActivities, ageBracket, category, format, searchQuery]
  );

  const extraFilters = (ageBracket !== "all" ? 1 : 0) + (format !== "all" ? 1 : 0);
  const anyFilter = extraFilters > 0 || category !== "all" || searchQuery !== "";
  const reset = () => {
    setAgeBracket("all");
    setCategory("all");
    setFormat("all");
    setSearchQuery("");
  };
  const ageLabel = KIDS_AGE_BRACKETS.find((b) => b.id === ageBracket)?.label;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search classes</span>
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-kids-ink/40" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Dance, chess, robotics, art…"
            className="min-h-12 w-full rounded-full border border-kids-ink/15 bg-white pl-10 pr-3 text-base text-kids-ink placeholder:text-kids-ink/60 focus:border-kids-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink"
          />
        </label>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-controls="kids-filters"
          className={cn(
            "inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink",
            showFilters || extraFilters ? "border-kids-ink bg-kids-ink text-white" : "border-kids-ink/15 bg-white text-kids-ink"
          )}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Filters{extraFilters ? ` · ${extraFilters}` : ""}
        </button>
      </div>

      <KidsCategoryStrip selected={category} onChange={setCategory} />

      {showFilters && (
        <div id="kids-filters" className="space-y-4 rounded-[20px] border border-kids-ink/10 bg-white p-4">
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold text-kids-ink">Child&apos;s age</legend>
            <div className="flex flex-wrap gap-2">
              {KIDS_AGE_BRACKETS.map((b) => (
                <Chip key={b.id} active={ageBracket === b.id} onClick={() => setAgeBracket(b.id)}>{b.id === "all" ? "Any age" : b.label}</Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold text-kids-ink">Where</legend>
            <div className="flex flex-wrap gap-2">
              <Chip active={format === "all"} onClick={() => setFormat("all")}>Anywhere</Chip>
              {FORMATS.map((f) => (
                <Chip key={f} active={format === f} onClick={() => setFormat(f)}>{KIDS_FORMATS[f].label}</Chip>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      <div className="flex min-h-11 items-center justify-between gap-3">
        <p role="status" className="text-[15px] text-kids-ink/75 tabular-nums">
          {filtered.length} {filtered.length === 1 ? "class" : "classes"}
          {ageLabel && ageBracket !== "all" ? ` · ${ageLabel}` : ""}
          {format !== "all" ? ` · ${KIDS_FORMATS[format].label}` : ""}
        </p>
        {anyFilter && (
          <button
            type="button"
            onClick={reset}
            className="-mr-2 inline-flex min-h-11 shrink-0 items-center rounded-full px-2 text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink"
          >
            Clear all
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <AppEmptyState
          tone="kids"
          framed
          icon={SearchX}
          title="No classes match"
          body="Try another age or topic."
          action={
            <button type="button" onClick={reset} className={actionClass("kids", "secondary")}>
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <KidsActivityCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
