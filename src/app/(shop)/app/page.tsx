import { CalendarCheck, MapPin, Store } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { CategoryTile } from "@/components/ui/category-tile";
import { AppButtonLink } from "@/components/app-ui/button";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { FeatureCard, ShortcutGrid } from "@/components/app-ui/feature-card";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { CardList, MediaCard } from "@/components/app-ui/media-card";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { HubScreen } from "@/components/app-ui/screen";
import { BrandHeader } from "@/components/app-ui/screen-header";
import { Section } from "@/components/app-ui/section";
import { isLate } from "@/core/cutoff";
import { weekdayIST } from "@/core/time";
import { isKidsVendorType } from "@/core/vendor-types";
import { getMyLocation, getMyPlans, getSearchRadius, listStores } from "@/features/consumer/queries";
import { LocationChip } from "@/features/consumer/components/location-chip";
import { SearchBar } from "@/features/consumer/components/search-bar";
import { StoreCard } from "@/features/consumer/components/store-card";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";
import { ageMeta } from "@/features/store/components/store-product-card";
import { getKidsActivities } from "@/features/kids/queries";
import { getCategories } from "@/features/platform/queries";
import { getStoreHome } from "@/features/store/queries";
import { parseAgeBand } from "@/features/store/schemas";
import { clockLabel } from "@/lib/clock";

export const metadata = { title: "Explore" };

/** Daily categories lead with the three routines households set up most. */
const DAILY_ORDER = ["tiffin", "water", "milk"];

export default async function ExplorePage() {
  // Independent reads run together; only listStores waits for the location.
  const [location, categories, searchRadius, { today, plans }, kidsActivities, storeHome] = await Promise.all([
    getMyLocation(),
    getCategories(),
    getSearchRadius(),
    getMyPlans(),
    getKidsActivities(),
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
  const todaySub = [due === 0 ? "All skipped today" : `${due} scheduled`, nextCutoff && `change by ${clockLabel(nextCutoff)}`].filter(Boolean).join(" · ");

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
    <HubScreen
      header={<BrandHeader trailing={<LocationChip label={location.label} source={location.source} />} search={<SearchBar />} />}
      lead={
        todayItems.length > 0 ? (
          <ListGroup label="Today">
            <ListRow icon={CalendarCheck} title="Today's deliveries" sub={todaySub} href="/app/plans" />
          </ListGroup>
        ) : undefined
      }
      footer={<ViewCartBar />}
    >
      <FeatureCard
        tone="kids"
        cover={<CoverArt theme="kids" />}
        title="Classes, camps and kits for your child"
        body="From local teachers reviewed by RUXs."
        action={
          <AppButtonLink tone="kids" href="/app/kids" block>
            Explore Kids
          </AppButtonLink>
        }
      />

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

      {daily.length > 0 && (
        <Section title="Daily essentials">
          <ShortcutGrid label="Daily essentials">
            {daily.map((k) => (
              <li key={k.id}>
                <CategoryTile id={k.id} label={k.shortLabel} href={`/app/category/${k.id}`} />
              </li>
            ))}
          </ShortcutGrid>
        </Section>
      )}

      <Section title="Stores near you" href={stores.length > 0 ? "/app/search" : undefined}>
        {location.source === "none" ? (
          <AppEmptyState
            framed
            size="compact"
            icon={MapPin}
            title="Share your location"
            body={`We show stores within ${searchRadius.km} km of you.`}
            action={
              <AppButtonLink variant="secondary" href="/app/account?next=/app">
                Add my address
              </AppButtonLink>
            }
          />
        ) : stores.length === 0 ? (
          <AppEmptyState
            framed
            size="compact"
            icon={Store}
            title={`No stores within ${searchRadius.km} km yet`}
            body="Try a wider radius on the stores list."
            action={
              <AppButtonLink variant="secondary" href="/app/search">
                Change radius
              </AppButtonLink>
            }
          />
        ) : (
          <CardList label="Stores near you">
            {stores.slice(0, 4).map((store) => (
              <li key={store.id}>
                <StoreCard store={store} />
              </li>
            ))}
          </CardList>
        )}
      </Section>

      {storeProducts.length > 0 && (
        <Section title="From the RUXs Store" href="/app/kids/shop" tone="kids">
          <Rail label="From the RUXs Store">
            {storeProducts.map((p) => (
              <RailItem key={p.id} width="sm">
                <MediaCard
                  tone="kids"
                  aspect="square"
                  image={p.image}
                  cover={<CoverArt theme={p.categoryId} />}
                  title={p.name}
                  meta={ageMeta(p.ageLabel)}
                  pricePaise={p.pricePaise}
                  mrpPaise={p.mrpPaise}
                  href={`/app/kids/shop/p/${p.slug}`}
                />
              </RailItem>
            ))}
          </Rail>
        </Section>
      )}
    </HubScreen>
  );
}
