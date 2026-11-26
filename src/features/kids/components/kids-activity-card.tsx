import Link from "next/link";
import { CoverArt } from "@/components/ui/cover-art";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import type { KidsActivityItem } from "../types";

/** One class: cover, title, one meta line, price. At most one Pill ("New"). */
export function KidsActivityCard({ item }: { item: KidsActivityItem }) {
  const price = item.trialPricePaise ?? item.pricePaise;
  const href = `/app/kids/services/${item.id}`;
  const isNew = item.vendor.reviewCount <= 0;
  const meta = [
    item.vendor.name,
    `Ages ${item.ageMin}–${item.ageMax}`,
    isNew ? null : item.vendor.rating.toFixed(1),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="group relative flex gap-3 rounded-[20px] border border-kids-ink/10 bg-white p-3 transition-colors hover:border-kids-ink/25 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-kids-ink">
      <CoverArt theme={item.category} className="h-20 w-20 shrink-0 rounded-control" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-kids-ink">
          <Link href={href} className="after:absolute after:inset-0 after:rounded-[20px] after:content-[''] focus-visible:outline-none">
            {item.name}
          </Link>
        </h3>
        <p className="mt-0.5 truncate text-[13px] tabular-nums text-kids-ink/75">
          {meta}
          {!isNew && <span className="sr-only"> out of 5, {item.vendor.reviewCount} {item.vendor.reviewCount === 1 ? "review" : "reviews"}</span>}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <PriceTag paise={price} unit={item.trialPricePaise ? "trial session" : "per session"} tone="kids" />
          {isNew && <Pill tone="good">New</Pill>}
        </div>
      </div>
    </article>
  );
}
