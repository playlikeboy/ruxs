import Link from "next/link";
import { formatINR } from "@/core/money";
import type { StoreCard as StoreCardData } from "@/features/consumer/queries";
import { StoreCover } from "./store-cover";

/** One nearby store: cover, name, one meta line, one price/status line. */
export function StoreCard({ store }: { store: StoreCardData }) {
  const status = !store.acceptingOrders ? { text: "Closed now", tone: "text-bad" } : !store.inRange ? { text: "Outside delivery area", tone: "text-warn" } : null;
  // No ratings yet: say so plainly rather than showing a score nobody gave.
  const rating = store.rating.average != null ? `${store.rating.average.toFixed(1)} (${store.rating.count})` : "New";
  const meta = [rating, store.kindLabels[0], store.area, store.distanceKm != null && `${store.distanceKm < 1 ? "<1" : store.distanceKm} km`]
    .filter(Boolean)
    .join(" · ");
  return (
    <Link
      href={`/app/store/${store.slug}`}
      className="group flex gap-3 rounded-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      <StoreCover cover={store.cover} alt="" className="h-20 w-20 shrink-0 rounded-control" />
      <div className="min-w-0 flex-1 py-0.5">
        <h3 className="truncate text-[15px] font-semibold text-ink group-hover:underline">{store.name}</h3>
        <p className="truncate text-[13px] text-muted tabular-nums">
          {store.rating.average != null && <span className="sr-only">Rated </span>}
          {meta}
        </p>
        {store.matchedItems.length > 0 && <p className="truncate text-[13px] text-ink">{store.matchedItems.slice(0, 2).join(", ")}</p>}
        <p className="mt-1 text-[13px]">
          <span className="text-muted">from </span>
          <span className="font-semibold tabular-nums text-ink">{formatINR(store.minPricePaise)}</span>
          {status && <span className={"font-medium " + status.tone}> · {status.text}</span>}
        </p>
      </div>
    </Link>
  );
}
