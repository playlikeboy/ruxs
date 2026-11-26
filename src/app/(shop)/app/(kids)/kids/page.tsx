import Link from "next/link";
import { MapPin, Package, Search } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { Section } from "@/components/app-ui/section";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AgeLinks } from "@/components/app-ui/age-links";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { KidsActivityCard } from "@/features/kids/components/kids-activity-card";
import { KidsWorkshopCard } from "@/features/kids/components/kids-workshop-card";
import { KidsSafetyGuarantee } from "@/features/kids/components/kids-safety-guarantee";
import { getKidsActivities, getKidsKits, getKidsWorkshops } from "@/features/kids/queries";
import { KIDS_CATEGORIES, type KidsCategoryId } from "@/core/kids";

export const metadata = { title: "RUXs Kids" };

const TOPICS: KidsCategoryId[] = ["stem", "arts", "logic", "sports", "music"];

export default async function KidsHomePage() {
  const [activities, workshops, kits] = await Promise.all([getKidsActivities(), getKidsWorkshops(), getKidsKits()]);
  const nothingNearby = activities.length === 0 && workshops.length === 0 && kits.length === 0;

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Kids" back="/app" backLabel="Back to Explore" />

      <div className="space-y-8 pt-4">
        <form action="/app/kids/activities" role="search" className="flex gap-2">
          <label htmlFor="kids-search" className="sr-only">Search classes</label>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-kids-ink/60" aria-hidden="true" />
            <input
              id="kids-search"
              name="q"
              type="search"
              placeholder="Dance, chess, robotics…"
              className="min-h-12 w-full min-w-0 rounded-full border border-kids-ink/15 bg-white pl-11 pr-4 text-base text-kids-ink placeholder:text-kids-ink/60 focus:border-kids-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink"
            />
          </div>
          <button type="submit" className={actionClass("kids", "primary", "shrink-0")}>
            Find
          </button>
        </form>

        {nothingNearby ? (
          <AppEmptyState
            tone="kids"
            framed
            icon={MapPin}
            title="No kids classes near you yet"
            body="We show providers that serve your area."
            action={
              <Link className={actionClass("kids", "secondary")} href="/app/account">
                Check my address
              </Link>
            }
          />
        ) : (
          <>
            <Section title="Child's age" tone="kids">
              <AgeLinks />
            </Section>

            <Section title="Topics" tone="kids">
              <Rail label="Topics">
                {TOPICS.map((id) => (
                  <RailItem key={id} width="sm">
                    <Link
                      href={`/app/kids/activities?topic=${id}`}
                      className="block overflow-hidden rounded-[20px] border border-kids-ink/10 bg-white transition-colors hover:border-kids-ink/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink"
                    >
                      <CoverArt theme={id} className="aspect-[4/3] w-full" />
                      <span className="block truncate px-3 py-2.5 text-[15px] font-semibold text-kids-ink">{KIDS_CATEGORIES[id].shortLabel}</span>
                    </Link>
                  </RailItem>
                ))}
              </Rail>
            </Section>

            {activities.length > 0 && (
              <Section title="Popular classes" href="/app/kids/activities" tone="kids">
                <div className="space-y-3">
                  {activities.slice(0, 3).map((a) => (
                    <KidsActivityCard key={a.id} item={a} />
                  ))}
                </div>
              </Section>
            )}

            {workshops.length > 0 && (
              <Section title="Workshops and camps" href="/app/kids/workshops" tone="kids">
                <Rail label="Workshops and camps">
                  {workshops.slice(0, 6).map((w) => (
                    <RailItem key={w.id} width="md">
                      <KidsWorkshopCard item={w} />
                    </RailItem>
                  ))}
                </Rail>
              </Section>
            )}
          </>
        )}

        <ListGroup tone="kids" label="More for families">
          {kits.length > 0 && <ListRow tone="kids" icon={Package} title="Kits from local stores" href="/app/kids/kits" />}
          <KidsSafetyGuarantee />
        </ListGroup>
      </div>
    </>
  );
}
