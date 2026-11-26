import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreCategory } from "@/features/store/queries";
import { parseAgeBand, parseStoreSort } from "@/features/store/schemas";
import { PackageOpen } from "lucide-react";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreAgeFilter, StoreCategoryChips, StoreClosedNotice, StoreSortLinks } from "@/features/store/components/store-filters";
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

export default async function StoreCategoryPage({ params, searchParams }: Props) {
  const [{ category }, sp] = await Promise.all([params, searchParams]);
  const page = await getStoreCategory(category, { age: parseAgeBand(sp.age), sort: parseStoreSort(sp.sort) });
  if (!page) notFound();
  const { settings, products, categories, age, sort } = page;
  const band = storeAgeBand(age);
  const basePath = `/app/kids/shop/${page.category.id}`;

  return (
    <>
      <StoreBar title={page.category.name} back="/app/kids/shop" />
      <div className="space-y-4 pt-4">
        {page.category.description && <p className="line-clamp-2 text-[15px] leading-snug text-kids-ink/75">{page.category.description}</p>}
        {!settings.isOpen && <StoreClosedNotice message={settings.closedMessage} />}
        <StoreCategoryChips categories={categories} active={page.category.id} age={age} />
        <StoreAgeFilter basePath={basePath} age={age} sort={sort} />
        <StoreSortLinks basePath={basePath} age={age} sort={sort} />

        {products.length === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={PackageOpen}
            title={band ? `Nothing here for ${band.label} yet` : "Nothing in this category yet"}
            body={band ? "Try another age band." : "Browse the other categories while RUXs stocks this one."}
            action={
              <Link href={band ? basePath : "/app/kids/shop"} className={actionClass("kids", "secondary")}>
                {band ? "Show all ages" : "Back to the store"}
              </Link>
            }
          />
        ) : (
          <>
            <p className="text-[13px] text-kids-ink/75" role="status">
              {products.length} {products.length === 1 ? "product" : "products"}
              {band ? ` for ${band.label}` : ""}
            </p>
            <ul role="list" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {products.map((p) => (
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
