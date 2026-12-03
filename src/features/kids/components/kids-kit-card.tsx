import { CoverArt } from "@/components/ui/cover-art";
import { MediaCard } from "@/components/app-ui/media-card";
import { Pill } from "@/components/app-ui/pill";
import type { KidsKitItem } from "../types";

/**
 * A learning kit from a local store, as a grid tile. It has no page of its own,
 * so the card opens the store that sells it, where "Add" knows the store's real
 * delivery fee, minimum order and pricing and asks before replacing another
 * store's bag. (A quick-add here would have to invent those values.)
 */
export function KidsKitCard({ item }: { item: KidsKitItem }) {
  return (
    <MediaCard
      tone="kids"
      aspect="square"
      href={`/app/store/${item.vendor.slug}`}
      title={item.name}
      meta={`Ages ${item.minAge}–${item.maxAge} · ${item.vendor.name}`}
      cover={<CoverArt theme={item.category === "all" ? "kits" : item.category} />}
      pricePaise={item.pricePaise}
      pill={item.nonToxicCertified ? <Pill tone="good">Non-toxic</Pill> : undefined}
    />
  );
}
