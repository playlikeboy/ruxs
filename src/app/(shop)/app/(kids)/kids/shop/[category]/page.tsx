import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PackageOpen } from "lucide-react";
import { getStoreCategory } from "@/features/store/queries";
import { parseAgeBand, parseStoreSort } from "@/features/store/schemas";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreAgeFilter, StoreCategoryChips, StoreClosedNotice, StoreSortLinks } from "@/features/store/components/store-filters";
import { CatalogScreen } from "@/components/app-ui/screen";
import { CardGrid } from "@/components/app-ui/media-card";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
import { storeAgeBand } from "@/core/store";

type Props = {
  params: Promise<{ category: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const page = await getStoreCategory(category);
  if (!page) return { title: "Category not found" };
  return {
    title: `${page.category.name} · RUXs Store`,
    description: page.category.description || `${page.category.name} for children from the RUXs Store.`,
  };
}

/** One Store category: Catalog (kids). Sibling categories, age, sort, then the grid. */
export default async function StoreCategoryPage({ params, searchParams }: Props) {
  const [{ category }, sp] = await Promise.all([params, searchParams]);
  const page = await getStoreCategory(category, { age: parseAgeBand(sp.age), sort: parseStoreSort(sp.sort) });
  if (!page) notFound();
  const { settings, products, categories, age, sort } = page;
  const band = storeAgeBand(age);
  const basePath = `/app/kids/shop/${page.category.id}`;
  const count = `${products.length} ${products.length === 1 ? "product" : "products"}${band ? ` for ${band.label}` : ""}`;

  return (
    <CatalogScreen
      tone="kids"
      header={<StoreBar title={page.category.name} back="/app/kids/shop" />}
      filters={
        <>
          {!settings.isOpen && <StoreClosedNotice message={settings.closedMessage} />}
          <StoreCategoryChips categories={categories} active={page.category.id} age={age} />
          <StoreAgeFilter basePath={basePath} age={age} sort={sort} />
          <StoreSortLinks basePath={basePath} age={age} sort={sort} />
        </>
      }
      count={count}
      empty={
        products.length === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={PackageOpen}
            title={band ? `Nothing here for ${band.label} yet` : "Nothing in this category yet"}
            body={band ? "Try another age band." : "Browse the other categories while RUXs stocks this one."}
            action={
              <AppButtonLink tone="kids" variant="secondary" href={band ? basePath : "/app/kids/shop"}>
                {band ? "Show all ages" : "Back to the store"}
              </AppButtonLink>
            }
          />
        ) : undefined
      }
    >
      <CardGrid label={page.category.name}>
        {products.map((p) => (
          <li key={p.id}>
            <StoreProductCard product={p} />
          </li>
        ))}
      </CardGrid>
    </CatalogScreen>
  );
}
