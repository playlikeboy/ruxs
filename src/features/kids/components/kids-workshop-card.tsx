import { CoverArt } from "@/components/ui/cover-art";
import { MediaCard } from "@/components/app-ui/media-card";
import { Pill } from "@/components/app-ui/pill";
import { formatBatchUrgency } from "@/core/kids";
import type { KidsWorkshopItem } from "../types";

/** One Pill for seats: a word plus colour (bad when full, warn when almost full). */
export function WorkshopSeatsPill({ batchSize, enrolledCount }: { batchSize: number; enrolledCount: number }) {
  const { spotsLeft, isFull, isAlmostFull } = formatBatchUrgency(batchSize, enrolledCount);
  if (isFull) return <Pill tone="bad">Full</Pill>;
  return (
    <Pill tone={isAlmostFull ? "warn" : "good"}>
      <span className="tabular-nums">{spotsLeft}</span> {spotsLeft === 1 ? "seat" : "seats"} left
    </Pill>
  );
}

/** A dated workshop or camp: cover, title, date and host, price, one seats Pill. */
export function KidsWorkshopCard({ item }: { item: KidsWorkshopItem }) {
  return (
    <MediaCard
      tone="kids"
      aspect="wide"
      href={`/app/kids/workshops/${item.id}`}
      title={item.title}
      meta={`${item.dateLabel} · ${item.vendor.name}`}
      cover={<CoverArt theme={item.category} />}
      pricePaise={item.pricePaise}
      priceUnit="per child"
      pill={<WorkshopSeatsPill batchSize={item.batchSize} enrolledCount={item.enrolledCount} />}
    />
  );
}
