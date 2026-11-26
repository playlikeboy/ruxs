import type { Metadata } from "next";
import { Tent } from "lucide-react";
import { getKidsWorkshops } from "@/features/kids/queries";
import { KidsWorkshopCard } from "@/features/kids/components/kids-workshop-card";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { AppEmptyState } from "@/components/app-ui/empty-state";

export const metadata: Metadata = {
  title: "Workshops and camps · RUXs Kids",
  description: "Weekend and holiday workshops and camps for children from providers near you.",
};

export default async function KidsWorkshopsPage() {
  const workshops = await getKidsWorkshops();

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Workshops and camps" back="/app/kids" backLabel="Back to Kids" />
      <div className="pt-4">
        {workshops.length === 0 ? (
          <AppEmptyState tone="kids" framed icon={Tent} title="No workshops right now" body="New dates appear here as providers add them." />
        ) : (
          <ul role="list" className="space-y-3">
            {workshops.map((ws) => (
              <li key={ws.id}>
                <KidsWorkshopCard item={ws} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
