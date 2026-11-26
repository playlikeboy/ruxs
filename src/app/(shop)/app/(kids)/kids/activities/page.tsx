import type { Metadata } from "next";
import { getKidsActivities } from "@/features/kids/queries";
import { getSearchRadius } from "@/features/consumer/queries";
import { SearchRadiusPicker } from "@/features/consumer/components/search-radius-picker";
import { KidsActivitiesView } from "@/features/kids/components/kids-activities-view";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { KIDS_AGE_BRACKETS, KIDS_CATEGORIES, type KidsAgeBracketId, type KidsCategoryId } from "@/core/kids";

export const metadata: Metadata = {
  title: "Kids classes · RUXs Kids",
  description: "Dance, music, chess, art, robotics and sports classes for children from providers near you.",
};

function pick(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function KidsActivitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [activities, sp, searchRadius] = await Promise.all([getKidsActivities(), searchParams, getSearchRadius()]);
  const age = pick(sp.age);
  const topic = pick(sp.topic);
  const initialAge = (KIDS_AGE_BRACKETS.some((b) => b.id === age) ? age : "all") as KidsAgeBracketId;
  const initialTopic = (Object.hasOwn(KIDS_CATEGORIES, topic) ? topic : "all") as KidsCategoryId;

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Classes" back="/app/kids" backLabel="Back to Kids" action={<SearchRadiusPicker km={searchRadius.km} />} />
      <div className="pt-4">
        <KidsActivitiesView
          initialActivities={activities}
          initialQuery={pick(sp.q).slice(0, 80)}
          initialAge={initialAge}
          initialTopic={initialTopic}
        />
      </div>
    </>
  );
}
