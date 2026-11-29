import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PackageOpen } from "lucide-react";
import { getStoreCollection } from "@/features/store/queries";
import { parseAgeBand, parseStoreSort } from "@/features/store/schemas";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreAgeFilter, StoreClosedNotice, StoreSortLinks } from "@/features/store/components/store-filters";
import { CatalogScreen } from "@/components/app-ui/screen";
import { CardGrid } from "@/components/app-ui/media-card";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
import { storeAgeBand } from "@/core/store";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getStoreCollection(slug);
  if (!page) return { title: "Collection not found" };
  return {
    title: `${page.collection.title} · RUXs Store`,
    description: page.collection.subtitle || `${page.collection.title}, picked by the RUXs Store.`,
  };
}

/** One curated collection: Catalog (kids). Lead line, age, sort, then the grid. */
export default async function StoreCollectionPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  // No ?sort= keeps the order RUXs arranged the collection in.
  const sortParam = sp.sort === undefined ? "curated" : parseStoreSort(sp.sort);
  const page = await getStoreCollection(slug, { age: parseAgeBand(sp.age), sort: sortParam });
  if (!page) notFound();
  const { settings, collection, age, sort } = page;
  const band = storeAgeBand(age);
  const basePath = `/app/kids/shop/c/${collection.slug}`;
  const n = collection.products.length;

  return (
    <CatalogScreen
      tone="kids"
      header={<StoreBar title={collection.title} back="/app/kids/shop" />}
      search={collection.subtitle ? <p className="text-ui-body text-kids-muted">{collection.subtitle}</p> : undefined}
      filters={
        <>
          {!settings.isOpen && <StoreClosedNotice message={settings.closedMessage} />}
          <StoreAgeFilter basePath={basePath} age={age} sort={sort} defaultSort="curated" />
          <StoreSortLinks basePath={basePath} age={age} sort={sort} defaultSort="curated" />
        </>
      }
      count={`${n} ${n === 1 ? "product" : "products"}${band ? ` for ${band.label}` : ""}`}
      empty={
        n === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={PackageOpen}
            title={band ? `Nothing here for ${band.label} yet` : "Nothing in this collection right now"}
            body={band ? "Try another age band." : "Browse the rest of the store while RUXs restocks it."}
            action={
              <AppButtonLink tone="kids" variant="secondary" href={band ? basePath : "/app/kids/shop"}>
                {band ? "Show all ages" : "Back to the store"}
              </AppButtonLink>
            }
          />
        ) : undefined
      }
    >
      <CardGrid label={collection.title}>
        {collection.products.map((p) => (
          <li key={p.id}>
            <StoreProductCard product={p} />
          </li>
        ))}
      </CardGrid>
    </CatalogScreen>
  );
}
