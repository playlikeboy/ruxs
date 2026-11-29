import { MapPin, SearchX, Store } from "lucide-react";
import { AppButtonLink } from "@/components/app-ui/button";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { CatalogScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { getMyLocation, getSearchRadius, listStores } from "@/features/consumer/queries";
import { CategoryBar } from "@/features/consumer/components/category-bar";
import { SearchRadiusPicker } from "@/features/consumer/components/search-radius-picker";
import { SearchBar } from "@/features/consumer/components/search-bar";
import { StoreFilterList } from "@/features/consumer/components/store-filter-list";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";
import { getCategories } from "@/features/platform/queries";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 60);
  const [location, searchRadius, categories] = await Promise.all([getMyLocation(), getSearchRadius(), getCategories()]);
  // An empty query lists every nearby store (the same geofenced call Explore makes).
  const stores = await listStores(
    query ? { q: query, latitude: location.latitude, longitude: location.longitude } : { latitude: location.latitude, longitude: location.longitude }
  );
  // "store" (code default) and "other" (DB) are both labelled "More"; keep one chip per label.
  const chips = categories.filter((k, i, all) => all.findIndex((x) => x.shortLabel === k.shortLabel) === i);
  const radius = <SearchRadiusPicker km={searchRadius.km} />;

  return (
    <CatalogScreen
      header={<ScreenHeader title={query ? `Results for “${query}”` : "Stores near you"} back="/app" backLabel="Back to Explore" />}
      search={<SearchBar defaultValue={query} />}
      filters={<CategoryBar categories={chips} />}
      empty={
        stores.length > 0 ? undefined : query ? (
          <AppEmptyState
            framed
            icon={SearchX}
            title={`No matches for “${query}”`}
            body="Try “thali”, “20L”, “milk”, a store name, or a wider radius."
            action={radius}
          />
        ) : location.source === "none" ? (
          <AppEmptyState
            framed
            icon={MapPin}
            title="Share your location"
            body={`We show stores within ${searchRadius.km} km of you.`}
            action={
              <AppButtonLink variant="secondary" href="/app/account?next=/app/search">
                Add my address
              </AppButtonLink>
            }
          />
        ) : (
          <AppEmptyState framed icon={Store} title={`No stores within ${searchRadius.km} km yet`} body="Try a wider radius." action={radius} />
        )
      }
      footer={<ViewCartBar />}
    >
      <StoreFilterList stores={stores} leading={radius} showCategories={false} />
    </CatalogScreen>
  );
}
