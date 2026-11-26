import Link from "next/link";
import { CalendarCheck, House, MapPin } from "lucide-react";
import { RuxsMark } from "@/components/marketing/ruxs-mark";
import { CoverArt } from "@/components/ui/cover-art";
import { CategoryTile } from "@/components/ui/category-tile";
import { AgeLinks } from "@/components/app-ui/age-links";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { MediaCard } from "@/components/app-ui/media-card";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { Section } from "@/components/app-ui/section";
import { actionClass } from "@/components/app-ui/tone";
import { getMyLocation, getMyPlans, getSearchRadius, listStores } from "@/features/consumer/queries";
import { getCategories } from "@/features/platform/queries";
import { isLate } from "@/core/cutoff";
import { isKidsVendorType } from "@/core/vendor-types";
import { weekdayIST } from "@/core/time";
import { LocationChip } from "@/features/consumer/components/location-chip";
import { SearchBar } from "@/features/consumer/components/search-bar";
import { StoreCard } from "@/features/consumer/components/store-card";
import { getKidsActivities } from "@/features/kids/queries";
import { getStoreHome } from "@/features/store/queries";
import { parseAgeBand } from "@/features/store/schemas";
import { getHomeBanners } from "@/features/banners/queries";
import { HeroCarousel } from "@/features/banners/components/hero-carousel";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";

export const metadata = { title: "Explore" };

/** Daily categories lead with the three routines households set up most. */
const DAILY_ORDER = ["tiffin", "water", "milk"];

export default async function ExplorePage() {
  // Independent reads run together; only listStores waits for the location.
  const [location, categories, searchRadius, { today, plans }, kidsActivities, banners, storeHome] = await Promise.all([
    getMyLocation(),
    getCategories(),
    getSearchRadius(),
    getMyPlans(),
    getKidsActivities(),
    getHomeBanners(),
    // The Store rail is a bonus on this screen: if the Store cannot load, Explore still renders.
    getStoreHome({ age: parseAgeBand(undefined) }).catch(() => null),
  ]);
  // listStores already applies the geofence: only stores within the household's search radius come back.
  const stores = await listStores({ latitude: location.latitude, longitude: location.longitude });

  // Plans that deliver today, summarised as one row that opens Plans.
  const weekday = weekdayIST(today);
  const now = new Date();
  const todayItems = plans
    .filter((p) => p.sub.days.includes(weekday) && p.sub.startsOn <= today && (!p.sub.endsOn || p.sub.endsOn >= today))
    .map((p) => ({
      skipped: p.changes.find((c) => c.serviceDate === today)?.kind === "skip",
      cutoffAt: p.product.cutoffAt,
      locked: isLate(now, today, p.product.cutoffAt),
    }));
  const due = todayItems.filter((i) => !i.skipped).length;
  const nextCutoff = todayItems
    .filter((i) => !i.locked)
    .map((i) => i.cutoffAt)
    .sort()[0];
  const todaySub = [`${due} due`, nextCutoff && `change by ${nextCutoff}`].filter(Boolean).join(" · ");

  // "store" (code default) and "other" (DB) are both labelled "More"; show one tile per label.
  const daily = categories
    .filter((k, i, all) => !isKidsVendorType(k.vendorType) && k.id !== "kids-kits" && all.findIndex((x) => x.shortLabel === k.shortLabel) === i)
    .map((k, i) => ({ k, rank: DAILY_ORDER.includes(k.id) ? DAILY_ORDER.indexOf(k.id) : DAILY_ORDER.length + i }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ k }) => k)
    .slice(0, 8);

  const classes = kidsActivities.slice(0, 8);
  const storeProducts =
    storeHome && storeHome.settings.isOpen ? (storeHome.featured.length > 0 ? storeHome.featured : storeHome.products).slice(0, 8) : [];

  return (
    <div className="pb-24">
      <h1 className="sr-only">Explore</h1>
      <div className="space-y-3 px-4 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/app"
            aria-label="RUXs home"
            className="inline-flex min-h-11 items-center gap-2 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RuxsMark className="h-9 w-9 shrink-0" aria-hidden="true" />
            <span className="text-lg font-extrabold tracking-[-0.03em] text-brand-deep">RUXs</span>
          </Link>
          <LocationChip label={location.label} source={location.source} />
        </div>
        <SearchBar />
      </div>

      <div className="space-y-8 px-4 pt-4">
        {todayItems.length > 0 && (
          <ListGroup label="Today">
            <ListRow icon={CalendarCheck} title="Today's deliveries" sub={todaySub} href="/app/plans" />
          </ListGroup>
        )}

        <article className="overflow-hidden rounded-[20px] border border-kids-ink/10 bg-white">
          <CoverArt theme="kids" className="h-32 w-full" />
          <div className="p-4">
            <h2 className="font-kids text-[22px] font-semibold leading-tight text-kids-ink [text-wrap:balance]">Classes, camps and kits for your child</h2>
            <p className="mt-1 text-[15px] text-kids-ink/75">From local teachers reviewed by RUXs.</p>
            <Link href="/app/kids" className={actionClass("kids", "primary", "mt-4 w-full")}>
              Explore Kids
            </Link>
          </div>
        </article>

        <Section title="Child's age" tone="kids">
          <AgeLinks />
        </Section>

        {classes.length > 0 && (
          <Section title="Classes near you" href="/app/kids/activities" tone="kids">
            <Rail label="Classes near you">
              {classes.map((a) => (
                <RailItem key={a.id} width="md">
                  <MediaCard
                    tone="kids"
                    aspect="wide"
                    cover={<CoverArt theme={a.category} />}
                    title={a.name}
                    meta={`${a.vendor.name} · Ages ${a.ageMin}–${a.ageMax}`}
                    pricePaise={a.pricePaise}
                    priceUnit="per session"
                    href={`/app/kids/services/${a.id}`}
                  />
                </RailItem>
              ))}
            </Rail>
          </Section>
        )}

        {storeProducts.length > 0 && (
          <Section title="RUXs Store" href="/app/kids/shop" tone="kids">
            <Rail label="RUXs Store">
              {storeProducts.map((p) => (
                <RailItem key={p.id} width="sm">
                  <MediaCard
                    tone="kids"
                    aspect="square"
                    image={p.image}
                    cover={<CoverArt theme={p.categoryId} />}
                    title={p.name}
                    meta={p.ageLabel}
                    pricePaise={p.pricePaise}
                    mrpPaise={p.mrpPaise}
                    href={`/app/kids/shop/p/${p.slug}`}
                  />
                </RailItem>
              ))}
            </Rail>
          </Section>
        )}

        <Section title="Daily essentials">
          {daily.length > 0 && (
            <div className="grid grid-cols-4 gap-x-2 gap-y-4">
              {daily.map((k) => (
                <CategoryTile key={k.id} id={k.id} label={k.shortLabel} href={`/app/category/${k.id}`} />
              ))}
            </div>
          )}
          <h3 className="pt-5 text-[15px] font-semibold text-ink">Stores near you</h3>
          {location.source === "none" ? (
            <AppEmptyState
              framed
              icon={MapPin}
              title="Share your location"
              body={`We show stores within ${searchRadius.km} km of you.`}
              action={
                <Link href="/app/account?next=/app" className={actionClass("daily", "secondary")}>
                  Add my address
                </Link>
              }
            />
          ) : stores.length === 0 ? (
            <AppEmptyState
              framed
              icon={House}
              title={`No stores within ${searchRadius.km} km yet`}
              body="Try a wider radius on the stores list."
              action={
                <Link href="/app/search" className={actionClass("daily", "secondary")}>
                  Change radius
                </Link>
              }
            />
          ) : (
            <>
              <ul role="list" className="space-y-4">
                {stores.slice(0, 4).map((store) => (
                  <li key={store.id}>
                    <StoreCard store={store} />
                  </li>
                ))}
              </ul>
              <Link
                href="/app/search"
                className="inline-flex min-h-11 items-center rounded-control text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                See all stores
              </Link>
            </>
          )}
        </Section>

        <HeroCarousel slides={banners} />
      </div>
      <ViewCartBar />
    </div>
  );
}
