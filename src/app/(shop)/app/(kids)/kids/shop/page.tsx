import type { Metadata } from "next";
import { PackageOpen } from "lucide-react";
import { getStoreHome } from "@/features/store/queries";
import { parseAgeBand } from "@/features/store/schemas";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreAgeFilter, StoreCategoryChips, StoreClosedNotice } from "@/features/store/components/store-filters";
import { HubScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { CardGrid } from "@/components/app-ui/media-card";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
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

/** Store home: Hub (kids). Filters, two curated rails, Featured, then everything. */
export default async function StoreHomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { settings, collections, featured, products, categories, age } = await getStoreHome({ age: parseAgeBand(sp.age) });
  const band = storeAgeBand(age);
  // Browse stays light: two curated rails plus Featured, then everything. An age filter shows only the grid.
  const rails = band ? [] : collections.filter((c) => c.products.length > 0).slice(0, 2);

  return (
    <HubScreen tone="kids" header={<StoreBar subtitle="Kits and toys, shipped by RUXs" />} lead={!settings.isOpen ? <StoreClosedNotice message={settings.closedMessage} /> : undefined}>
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
              <AppButtonLink tone="kids" variant="secondary" href="/app/kids/shop">
                Show all ages
              </AppButtonLink>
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
          <Section title={band ? `For ${band.label}` : "All products"} lead={`${products.length} ${products.length === 1 ? "product" : "products"}`} tone="kids">
            <CardGrid label={band ? `Products for ${band.label}` : "All products"}>
              {products.map((p) => (
                <li key={p.id}>
                  <StoreProductCard product={p} />
                </li>
              ))}
            </CardGrid>
          </Section>
        </>
      )}
    </HubScreen>
  );
}
