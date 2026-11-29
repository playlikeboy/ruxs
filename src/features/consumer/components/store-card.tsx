import { CoverArt } from "@/components/ui/cover-art";
import { MediaCard } from "@/components/app-ui/media-card";
import { Pill } from "@/components/app-ui/pill";
import type { StoreCard as StoreCardData } from "@/features/consumer/queries";

/** "Under 1 km" / "3 km", or nothing when the household has no location. */
export function distanceLabel(km: number | null): string | null {
  if (km == null) return null;
  return km < 1 ? "Under 1 km" : `${km} km`;
}

/**
 * One nearby store as a row card: cover (photo or drawn art), name, one meta line
 * (rating, category, area, distance) and the lowest price. A pill appears only
 * when the store can't take the order: closed, or outside its delivery area.
 */
export function StoreCard({ store }: { store: StoreCardData }) {
  // Only a problem earns a pill; a healthy store shows its rating in the meta line ("New" when nobody has rated yet).
  const pill = !store.acceptingOrders ? (
    <Pill tone="bad" dot>
      Closed now
    </Pill>
  ) : !store.inRange ? (
    <Pill tone="warn" dot>
      Outside delivery area
    </Pill>
  ) : undefined;
  const rating = store.rating.average != null ? `★ ${store.rating.average.toFixed(1)} (${store.rating.count})` : "New";
  const meta =
    store.matchedItems.length > 0
      ? `Has ${store.matchedItems.slice(0, 2).join(", ")}`
      : [rating, store.kindLabels[0], store.area, distanceLabel(store.distanceKm)].filter(Boolean).join(" · ");
  return (
    <MediaCard
      layout="row"
      href={`/app/store/${store.slug}`}
      title={store.name}
      meta={meta}
      image={store.coverUrl}
      cover={<CoverArt theme={store.cover.id} />}
      pill={pill}
      pricePaise={store.minPricePaise}
      priceUnit="onwards"
    />
  );
}
