import { GraduationCap, Store } from "lucide-react";
import type { Metadata } from "next";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { notFound } from "next/navigation";
import { getMyLocation, getSearchRadius, listStores } from "@/features/consumer/queries";
import { getCategories } from "@/features/platform/queries";
import { SearchRadiusPicker } from "@/features/consumer/components/search-radius-picker";
import { CategoryBar } from "@/features/consumer/components/category-bar";
import { SearchBar } from "@/features/consumer/components/search-bar";
import { StoreFilterList } from "@/features/consumer/components/store-filter-list";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params;
  const categories = await getCategories();
  const config = categories.find((k) => k.id === kind);
  if (!config) return { title: "Category" };
  return {
    title: `${config.label} Near You`,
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

  return (
    <div className="pb-24">
      <div className="sticky top-0 z-20 space-y-3 border-b border-line bg-app-surface px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <SearchBar />
        <CategoryBar categories={categories} active={kind} />
      </div>
      <div className="space-y-6 px-4 pt-4">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink">{config.label}</h1>
          <SearchRadiusPicker km={searchRadius.km} />
        </div>

        {isKids && (
          <ListGroup label="Kids Zone">
            <ListRow icon={GraduationCap} title="Kids classes and kits" href="/app/kids" />
          </ListGroup>
        )}
        {stores.length === 0 ? (
          <AppEmptyState
            framed
            icon={Store}
            title={`No ${config.shortLabel.toLowerCase()} stores within ${searchRadius.km} km yet`}
            body="Try a wider radius, or check your location."
          />
        ) : (
          <StoreFilterList stores={stores} />
        )}
      </div>
      <ViewCartBar />
    </div>
  );
}
