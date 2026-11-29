import { CoverArt } from "@/components/ui/cover-art";
import { MediaCard } from "@/components/app-ui/media-card";
import { Pill } from "@/components/app-ui/pill";
import type { KidsActivityItem } from "../types";

/** One class as a row card: topic cover, title, one meta line, price. "New" when it has no reviews yet. */
export function KidsActivityCard({ item }: { item: KidsActivityItem }) {
  const isNew = item.vendor.reviewCount <= 0;
  const meta = [`Ages ${item.ageMin}–${item.ageMax}`, item.vendor.name, isNew ? null : `Rated ${item.vendor.rating.toFixed(1)}`].filter(Boolean).join(" · ");
  return (
    <MediaCard
      tone="kids"
      layout="row"
      href={`/app/kids/services/${item.id}`}
      title={item.name}
      meta={meta}
      cover={<CoverArt theme={item.category} />}
      pricePaise={item.trialPricePaise ?? item.pricePaise}
      priceUnit={item.trialPricePaise ? "trial" : "per session"}
      pill={isNew ? <Pill tone="accent">New</Pill> : undefined}
    />
  );
}
