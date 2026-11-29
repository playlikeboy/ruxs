import { MapPin, SearchX } from "lucide-react";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
import { CardList } from "@/components/app-ui/media-card";
import { KidsActivityCard } from "./kids-activity-card";
import type { KidsActivityItem } from "../types";

/**
 * The results of the Classes catalog: row cards, or one empty state with the
 * single way out ("Show all ages" when an age is set, otherwise "Clear filters").
 * Filtering happens on the server from the URL, so every filter is a link.
 */
export function KidsActivitiesView({ items, nearbyCount, clearAgeHref, clearAllHref }: { items: KidsActivityItem[]; nearbyCount: number; clearAgeHref?: string; clearAllHref?: string }) {
  if (nearbyCount === 0) {
    return (
      <AppEmptyState
        tone="kids"
        framed
        icon={MapPin}
        title="No classes near you yet"
        body="We show teachers who serve your area. Widen the search radius above, or check back soon."
        action={
          <AppButtonLink tone="kids" variant="secondary" href="/app/kids/workshops">
            See workshops
          </AppButtonLink>
        }
      />
    );
  }
  if (items.length === 0) {
    return (
      <AppEmptyState
        tone="kids"
        framed
        icon={SearchX}
        title="No classes match"
        body={clearAgeHref ? "No class here fits that age yet. Try all ages." : "Try another topic or a shorter search."}
        action={
          clearAgeHref ? (
            <AppButtonLink tone="kids" variant="secondary" href={clearAgeHref}>
              Show all ages
            </AppButtonLink>
          ) : clearAllHref ? (
            <AppButtonLink tone="kids" variant="secondary" href={clearAllHref}>
              Clear filters
            </AppButtonLink>
          ) : undefined
        }
      />
    );
  }
  return (
    <CardList label="Classes">
      {items.map((item) => (
        <li key={item.id}>
          <KidsActivityCard item={item} />
        </li>
      ))}
    </CardList>
  );
}
