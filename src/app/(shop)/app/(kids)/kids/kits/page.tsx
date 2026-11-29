import type { Metadata } from "next";
import { Package } from "lucide-react";
import { getKidsKits } from "@/features/kids/queries";
import { KidsKitCard } from "@/features/kids/components/kids-kit-card";
import { kidsCatalogHref } from "@/features/kids/components/kids-age-filter";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { CatalogScreen } from "@/components/app-ui/screen";
import { ChipLinks } from "@/components/app-ui/chip-links";
import { CardGrid } from "@/components/app-ui/media-card";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
import { KIDS_CATEGORIES, type KidsCategoryId } from "@/core/kids";

export const metadata: Metadata = {
  title: "Learning kits · RUXs Kids",
  description: "Science, craft and puzzle kits for children from stores near you.",
};

const PATH = "/app/kids/kits";

export default async function KidsKitsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [kits, sp] = await Promise.all([getKidsKits(), searchParams]);
  const raw = Array.isArray(sp.topic) ? sp.topic[0] : sp.topic;
  // Topic chips only for topics that have kits, and only when there is a choice to make.
  const topics = [...new Set(kits.map((k) => k.category))].filter((id) => id !== "all" && Object.hasOwn(KIDS_CATEGORIES, id));
  const topic = (raw && topics.includes(raw as KidsCategoryId) ? raw : "all") as KidsCategoryId;
  const results = topic === "all" ? kits : kits.filter((k) => k.category === topic);

  return (
    <CatalogScreen
      tone="kids"
      header={<ScreenHeader tone="kids" title="Learning kits" subtitle="From stores near you" back="/app/kids" backLabel="Back to Kids" />}
      filters={
        topics.length > 1 ? (
          <ChipLinks
            tone="kids"
            label="Topics"
            active={topic}
            items={(["all", ...topics] as KidsCategoryId[]).map((id) => ({ key: id, label: KIDS_CATEGORIES[id].shortLabel, href: kidsCatalogHref(PATH, { topic: id }) }))}
          />
        ) : undefined
      }
      count={results.length > 0 ? `${results.length} ${results.length === 1 ? "kit" : "kits"}` : undefined}
      empty={
        results.length === 0 ? (
          <AppEmptyState
            tone="kids"
            framed
            icon={Package}
            title="No kits near you yet"
            body="Kits appear here when a store in your area lists them."
            action={
              <AppButtonLink tone="kids" variant="secondary" href="/app/kids/shop">
                Browse the RUXs Store
              </AppButtonLink>
            }
          />
        ) : undefined
      }
    >
      <CardGrid label="Learning kits">
        {results.map((kit) => (
          <li key={kit.id}>
            <KidsKitCard item={kit} />
          </li>
        ))}
      </CardGrid>
    </CatalogScreen>
  );
}
