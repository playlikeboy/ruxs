import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreCollection } from "@/features/store/queries";
import { parseAgeBand, parseStoreSort } from "@/features/store/schemas";
import { PackageOpen } from "lucide-react";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreAgeFilter, StoreClosedNotice, StoreSortLinks } from "@/features/store/components/store-filters";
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

export default async function StoreCollectionPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  // No ?sort= keeps the order RUXs arranged the collection in.
  const sortParam = sp.sort === undefined ? "curated" : parseStoreSort(sp.sort);
  const page = await getStoreCollection(slug, { age: parseAgeBand(sp.age), sort: sortParam });
  if (!page) notFound();
  const { settings, collection, age, sort } = page;
  const band = storeAgeBand(age);
  const basePath = `/app/kids/shop/c/${collection.slug}`;

  return (
    <>
      <StoreBar title={collection.title} back="/app/kids/shop" />
      <div className="space-y-4 pt-4">
        {collection.subtitle && <p className="line-clamp-2 text-[15px] leading-snug text-kids-ink/75">{collection.subtitle}</p>}
        {!settings.isOpen && <StoreClosedNotice message={settings.closedMessage} />}
        <StoreAgeFilter basePath={basePath} age={age} sort={sort} defaultSort="curated" />
        <StoreSortLinks basePath={basePath} age={age} sort={sort} defaultSort="curated" />

        {collection.products.length === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={PackageOpen}
            title={band ? `Nothing here for ${band.label} yet` : "Nothing in this collection right now"}
            body={band ? "Try another age band." : "Browse the rest of the store while RUXs restocks it."}
            action={
              <Link href={band ? basePath : "/app/kids/shop"} className={actionClass("kids", "secondary")}>
                {band ? "Show all ages" : "Back to the store"}
              </Link>
            }
          />
        ) : (
          <>
            <p className="text-[13px] text-kids-ink/75" role="status">
              {collection.products.length} {collection.products.length === 1 ? "product" : "products"}
              {band ? ` for ${band.label}` : ""}
            </p>
            <ul role="list" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {collection.products.map((p) => (
                <li key={p.id}>
                  <StoreProductCard product={p} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
