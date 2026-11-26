import type { Metadata } from "next";
import Link from "next/link";
import { PackageOpen } from "lucide-react";
import { getStoreHome } from "@/features/store/queries";
import { parseAgeBand } from "@/features/store/schemas";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreAgeFilter, StoreCategoryChips, StoreClosedNotice } from "@/features/store/components/store-filters";
import { Section } from "@/components/app-ui/section";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { storeAgeBand } from "@/core/store";
import type { StoreProductCard as Product } from "@/features/store/types";

export const metadata: Metadata = {
  title: "RUXs Store · RUXs Kids",
  description: "DIY kits, robotics, science sets, art supplies and puzzles for children, sold and shipped by RUXs.",
};

function ProductRail({ label, products }: { label: string; products: Product[] }) {
  return (
    <Rail label={label}>
      {products.slice(0, 8).map((p) => (
        <RailItem key={p.id} width="sm">
          <StoreProductCard product={p} />
        </RailItem>
      ))}
    </Rail>
  );
}

export default async function StoreHomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { settings, collections, featured, products, categories, age } = await getStoreHome({ age: parseAgeBand(sp.age) });
  const band = storeAgeBand(age);
  // Browse stays light: two curated rails plus Featured, then everything.
  const rails = band ? [] : collections.filter((c) => c.products.length > 0).slice(0, 2);

  return (
    <>
      <StoreBar />
      {!settings.isOpen && <StoreClosedNotice message={settings.closedMessage} />}

      <div className="space-y-8 pt-4">
        <div className="space-y-3">
          <StoreCategoryChips categories={categories} active={null} age={age} />
          <StoreAgeFilter basePath="/app/kids/shop" age={age} />
        </div>

        {products.length === 0 ? (
          <AppEmptyState
            tone="kids"
            icon={PackageOpen}
            title={band ? `Nothing for ${band.label} yet` : "The shelves are being stocked"}
            body={band ? "Try another age, or see everything in the store." : "Products appear here as soon as RUXs lists them."}
            action={
              band ? (
                <Link href="/app/kids/shop" className={actionClass("kids", "secondary")}>
                  Show all ages
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            {rails.map((c) => (
              <Section key={c.id} id={`col-${c.slug}`} title={c.title} href={`/app/kids/shop/c/${c.slug}`} tone="kids">
                <ProductRail label={c.title} products={c.products} />
              </Section>
            ))}
            {!band && featured.length > 0 && (
              <Section title="Featured" tone="kids">
                <ProductRail label="Featured" products={featured} />
              </Section>
            )}
            <Section title={band ? `For ${band.label}` : "All products"} tone="kids">
              <ul role="list" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {products.map((p) => (
                  <li key={p.id}>
                    <StoreProductCard product={p} />
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}
      </div>
    </>
  );
}
