import { GraduationCap, MapPin, Store } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppButtonLink } from "@/components/app-ui/button";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { CatalogScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { getMyLocation, getSearchRadius, listStores } from "@/features/consumer/queries";
import { SearchRadiusPicker } from "@/features/consumer/components/search-radius-picker";
import { StoreFilterList } from "@/features/consumer/components/store-filter-list";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";
import { getCategories } from "@/features/platform/queries";

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params;
  const categories = await getCategories();
  const config = categories.find((k) => k.id === kind);
  if (!config) return { title: "Category" };
  return {
    title: `${config.label} near you`,
    description: `${config.blurb}. Order or book directly from local neighbourhood providers on RUXs.`,
    openGraph: {
      title: `${config.label} · RUXs`,
      description: `${config.blurb}. Local neighbourhood doorstep service.`,
    },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const [categories, searchRadius, location] = await Promise.all([getCategories(), getSearchRadius(), getMyLocation()]);
  const config = categories.find((k) => k.id === kind);
  if (!config) notFound();

  const stores = await listStores({
    kind,
    latitude: location.latitude,
    longitude: location.longitude,
  });

  const isKids = kind === "kids" || kind === "kids-kits";
  const radius = <SearchRadiusPicker km={searchRadius.km} />;
  const noun = config.shortLabel.toLowerCase();

  return (
    <CatalogScreen
      header={<ScreenHeader title={config.label} subtitle={config.blurb || undefined} back="/app" backLabel="Back to Explore" />}
      filters={
        isKids ? (
          <ListGroup label="Kids Zone">
            <ListRow icon={GraduationCap} title="Kids classes and kits" sub="Browse the Kids Zone" href="/app/kids" />
          </ListGroup>
        ) : undefined
      }
      empty={
        stores.length > 0 ? undefined : location.source === "none" ? (
          <AppEmptyState
            framed
            icon={MapPin}
            title="Share your location"
            body={`We show ${noun} stores within ${searchRadius.km} km of you.`}
            action={
              <AppButtonLink variant="secondary" href={`/app/account?next=/app/category/${kind}`}>
                Add my address
              </AppButtonLink>
            }
          />
        ) : (
          <AppEmptyState framed icon={Store} title={`No ${noun} stores within ${searchRadius.km} km`} body="Change the radius to look further." action={radius} />
        )
      }
      footer={<ViewCartBar />}
    >
      <StoreFilterList stores={stores} leading={radius} showCategories={false} />
    </CatalogScreen>
  );
}
