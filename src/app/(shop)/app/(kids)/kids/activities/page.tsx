import type { Metadata } from "next";
import { getKidsActivities } from "@/features/kids/queries";
import { getSearchRadius } from "@/features/consumer/queries";
import { SearchRadiusPicker } from "@/features/consumer/components/search-radius-picker";
import { KidsActivitiesView } from "@/features/kids/components/kids-activities-view";
import { KidsAgeFilter, kidsCatalogHref } from "@/features/kids/components/kids-age-filter";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { CatalogScreen } from "@/components/app-ui/screen";
import { SearchField } from "@/components/app-ui/search-field";
import { ChipLinks } from "@/components/app-ui/chip-links";
import { filterKidsActivities, KIDS_AGE_BRACKETS, KIDS_CATEGORIES, type KidsAgeBracketId, type KidsCategoryId } from "@/core/kids";

export const metadata: Metadata = {
  title: "Kids classes",
  description: "Dance, music, chess, art, robotics and sports classes for children from providers near you.",
};

const PATH = "/app/kids/activities";
const TOPICS: KidsCategoryId[] = ["all", "stem", "arts", "logic", "sports", "music"];

function pick(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function KidsActivitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [activities, sp, searchRadius] = await Promise.all([getKidsActivities(), searchParams, getSearchRadius()]);
  const rawAge = pick(sp.age);
  const rawTopic = pick(sp.topic);
  const q = pick(sp.q).trim().slice(0, 80);
  const age = (KIDS_AGE_BRACKETS.some((b) => b.id === rawAge) ? rawAge : "all") as KidsAgeBracketId;
  const topic = (Object.hasOwn(KIDS_CATEGORIES, rawTopic) ? rawTopic : "all") as KidsCategoryId;

  const results = filterKidsActivities(
    activities.map((a) => ({ ...a, minAge: a.ageMin, maxAge: a.ageMax })),
    { ageBracket: age, category: topic, searchQuery: q }
  );

  const href = (next: { age?: string; topic?: string }) => kidsCatalogHref(PATH, { q, topic, age, ...next });
  const ageLabel = KIDS_AGE_BRACKETS.find((b) => b.id === age)?.label;
  const count = [
    `${results.length} ${results.length === 1 ? "class" : "classes"}`,
    age !== "all" ? ageLabel : null,
    q ? `matching “${q}”` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <CatalogScreen
      tone="kids"
      header={<ScreenHeader tone="kids" title="Classes" back="/app/kids" backLabel="Back to Kids" />}
      search={<SearchField tone="kids" action={PATH} label="Search classes" placeholder="Dance, chess, robotics…" defaultValue={q} />}
      filters={
        activities.length === 0 ? undefined : (
          <>
            <ChipLinks
              tone="kids"
              label="Topics"
              active={topic}
              items={TOPICS.map((id) => ({ key: id, label: KIDS_CATEGORIES[id].shortLabel, href: href({ topic: id }) }))}
            />
            <KidsAgeFilter active={age} hrefFor={(a) => href({ age: a })} />
          </>
        )
      }
      count={results.length > 0 ? count : undefined}
      countAside={<SearchRadiusPicker tone="kids" km={searchRadius.km} />}
    >
      <KidsActivitiesView
        items={results}
        nearbyCount={activities.length}
        clearAgeHref={age !== "all" ? href({ age: "all" }) : undefined}
        clearAllHref={topic !== "all" || q ? PATH : undefined}
      />
    </CatalogScreen>
  );
}
