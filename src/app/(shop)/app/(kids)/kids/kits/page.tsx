import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { getKidsKits } from "@/features/kids/queries";
import { KidsKitCard } from "@/features/kids/components/kids-kit-card";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";

export const metadata: Metadata = {
  title: "Learning kits · RUXs Kids",
  description: "Science, craft and puzzle kits for children from stores near you.",
};

export default async function KidsKitsPage() {
  const kits = await getKidsKits();

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Kits from local stores" back="/app/kids" backLabel="Back to Kids" />
      <div className="pt-4">
        {kits.length === 0 ? (
          <AppEmptyState
            tone="kids"
            framed
            icon={Package}
            title="No kits near you yet"
            body="Kits appear here when a store in your area lists them."
            action={
              <Link href="/app/kids/shop" className={actionClass("kids", "secondary")}>
                Browse the RUXs Store
              </Link>
            }
          />
        ) : (
          <ul role="list" className="space-y-3">
            {kits.map((kit) => (
              <li key={kit.id}>
                <KidsKitCard item={kit} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
