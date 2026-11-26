import Link from "next/link";
import { House, MapPin, SearchX } from "lucide-react";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { getMyLocation, getSearchRadius, listStores } from "@/features/consumer/queries";
import { SearchRadiusPicker } from "@/features/consumer/components/search-radius-picker";
import { SearchBar } from "@/features/consumer/components/search-bar";
import { StoreFilterList } from "@/features/consumer/components/store-filter-list";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 60);
  const [location, searchRadius] = await Promise.all([getMyLocation(), getSearchRadius()]);
  // An empty query lists every nearby store (the same geofenced call Explore makes).
  const stores = await listStores(
    query ? { q: query, latitude: location.latitude, longitude: location.longitude } : { latitude: location.latitude, longitude: location.longitude }
  );

  return (
    <div className="pb-24">
      <div className="sticky top-0 z-20 border-b border-line bg-app-surface px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <SearchBar defaultValue={query} />
      </div>
      <div className="space-y-6 px-4 pt-4">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink tabular-nums">
            {query ? `${stores.length} ${stores.length === 1 ? "result" : "results"} for “${query}”` : "Stores near you"}
          </h1>
          <SearchRadiusPicker km={searchRadius.km} />
        </div>

        {stores.length > 0 ? (
          <StoreFilterList stores={stores} />
        ) : query ? (
          <AppEmptyState framed icon={SearchX} title="No matches" body="Try “robotics”, “art”, “thali”, “20L”, a store name, or a wider radius." />
        ) : location.source === "none" ? (
          <AppEmptyState
            framed
            icon={MapPin}
            title="Share your location"
            body={`We show stores within ${searchRadius.km} km of you.`}
            action={
              <Link href="/app/account?next=/app/search" className={actionClass("daily", "secondary")}>
                Add my address
              </Link>
            }
          />
        ) : (
          <AppEmptyState framed icon={House} title={`No stores within ${searchRadius.km} km yet`} body="Try a wider radius." />
        )}
      </div>
      <ViewCartBar />
    </div>
  );
}
