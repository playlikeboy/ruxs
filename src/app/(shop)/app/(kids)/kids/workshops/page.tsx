import type { Metadata } from "next";
import { Tent } from "lucide-react";
import { getKidsWorkshops } from "@/features/kids/queries";
import { KidsWorkshopCard, workshopDates } from "@/features/kids/components/kids-workshop-card";
import { KidsAgeFilter, kidsCatalogHref } from "@/features/kids/components/kids-age-filter";
import { istNoon } from "@/features/kids/components/booking-display";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { CatalogScreen } from "@/components/app-ui/screen";
import { ChipLinks } from "@/components/app-ui/chip-links";
import { CardList } from "@/components/app-ui/media-card";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
import { KIDS_AGE_BRACKETS, matchesAgeBracket, type KidsAgeBracketId } from "@/core/kids";
import { todayIST } from "@/core/time";
import type { KidsWorkshopItem } from "@/features/kids/types";

export const metadata: Metadata = {
  title: "Workshops and camps · RUXs Kids",
  description: "Weekend and holiday workshops and camps for children from providers near you.",
};

const PATH = "/app/kids/workshops";
const WHEN = [
  { key: "all", label: "All dates" },
  { key: "week", label: "This week" },
  { key: "weekend", label: "Weekends" },
  { key: "camps", label: "Camps" },
] as const;
type When = (typeof WHEN)[number]["key"];

const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });

/** Date filters read from the workshop's own dates: within 7 days, starts on Sat/Sun, or runs 2+ days. */
function matchesWhen(item: KidsWorkshopItem, when: When, today: string): boolean {
  if (when === "all") return true;
  const { start, end } = workshopDates(item);
  if (when === "camps") return end > start;
  const at = istNoon(start);
  if (Number.isNaN(at.getTime())) return false;
  if (when === "weekend") return ["Sat", "Sun"].includes(weekdayFmt.format(at));
  const days = (at.getTime() - istNoon(today).getTime()) / 86_400_000;
  return days >= 0 && days < 7;
}

function pick(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function KidsWorkshopsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [workshops, sp] = await Promise.all([getKidsWorkshops(), searchParams]);
  const rawAge = pick(sp.age);
  const rawWhen = pick(sp.when);
  const age = (KIDS_AGE_BRACKETS.some((b) => b.id === rawAge) ? rawAge : "all") as KidsAgeBracketId;
  const when: When = WHEN.some((w) => w.key === rawWhen) ? (rawWhen as When) : "all";
  const today = todayIST();

  const results = workshops.filter((w) => (age === "all" || matchesAgeBracket(w.minAge, w.maxAge, age)) && matchesWhen(w, when, today));
  const href = (next: { age?: string; when?: string }) => kidsCatalogHref(PATH, { when, age, ...next });
  const filtered = age !== "all" || when !== "all";

  const empty =
    workshops.length === 0 ? (
      <AppEmptyState tone="kids" framed icon={Tent} title="No workshops right now" body="New dates appear here as providers add them." />
    ) : results.length === 0 ? (
      <AppEmptyState
        tone="kids"
        framed
        icon={Tent}
        title="No workshops match"
        body={age !== "all" ? "Nothing on these dates fits that age. Try all ages." : "Nothing on these dates yet. Try all dates."}
        action={
          <AppButtonLink tone="kids" variant="secondary" href={age !== "all" ? href({ age: "all" }) : PATH}>
            {age !== "all" ? "Show all ages" : "Show all dates"}
          </AppButtonLink>
        }
      />
    ) : undefined;

  return (
    <CatalogScreen
      tone="kids"
      header={<ScreenHeader tone="kids" title="Workshops and camps" back="/app/kids" backLabel="Back to Kids" />}
      filters={
        workshops.length > 0 ? (
          <>
            <ChipLinks tone="kids" label="Dates" active={when} items={WHEN.map((w) => ({ key: w.key, label: w.label, href: href({ when: w.key }) }))} />
            <KidsAgeFilter active={age} hrefFor={(a) => href({ age: a })} />
          </>
        ) : undefined
      }
      count={filtered || results.length > 0 ? `${results.length} ${results.length === 1 ? "workshop" : "workshops"}` : undefined}
      empty={empty}
    >
      <CardList label="Workshops and camps">
        {results.map((ws) => (
          <li key={ws.id}>
            <KidsWorkshopCard item={ws} layout="row" />
          </li>
        ))}
      </CardList>
    </CatalogScreen>
  );
}
