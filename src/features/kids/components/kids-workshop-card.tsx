import { CoverArt } from "@/components/ui/cover-art";
import { MediaCard } from "@/components/app-ui/media-card";
import { Pill } from "@/components/app-ui/pill";
import { formatBatchUrgency } from "@/core/kids";
import { formatDateRange } from "./booking-display";
import type { KidsWorkshopItem } from "../types";

/** One Pill for seats: a word plus colour (bad when full, warn when almost full). */
export function WorkshopSeatsPill({ batchSize, enrolledCount }: { batchSize: number; enrolledCount: number }) {
  const { spotsLeft, isFull, isAlmostFull } = formatBatchUrgency(batchSize, enrolledCount);
  if (isFull) return <Pill tone="bad">Full</Pill>;
  return (
    <Pill tone={isAlmostFull ? "warn" : "good"}>
      <span className="tabular-nums">{`${spotsLeft} ${spotsLeft === 1 ? "seat" : "seats"} left`}</span>
    </Pill>
  );
}

/** The start and end YYYY-MM-DD of a workshop item (its dateLabel is "start to end"). */
export function workshopDates(item: KidsWorkshopItem): { start: string; end: string } {
  const [start = "", end = start] = item.dateLabel.split(" to ");
  return { start, end };
}

/** A dated workshop or camp: cover, title, dates and host, price, one seats Pill. */
export function KidsWorkshopCard({ item, layout = "tile" }: { item: KidsWorkshopItem; layout?: "tile" | "row" }) {
  const { start, end } = workshopDates(item);
  return (
    <MediaCard
      tone="kids"
      layout={layout}
      aspect="wide"
      href={`/app/kids/workshops/${item.id}`}
      title={item.title}
      meta={`${formatDateRange(start, end)} · ${item.vendor.name}`}
      cover={<CoverArt theme={item.category === "all" ? "camp" : item.category} />}
      pricePaise={item.pricePaise}
      priceUnit="per child"
      pill={<WorkshopSeatsPill batchSize={item.batchSize} enrolledCount={item.enrolledCount} />}
    />
  );
}
