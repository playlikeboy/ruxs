import type { Metadata } from "next";
import { getAvailableHolidayPasses, getMyKidsPasses } from "@/features/kids/queries";
import { hexclave } from "@/lib/auth/hexclave";
import { PassesManager } from "@/features/kids/components/passes-manager";
import { ScreenHeader } from "@/components/app-ui/screen-header";

export const metadata: Metadata = {
  title: "Passes · RUXs Kids",
  description: "Holiday and weekend session passes for kids classes and workshops.",
};

export default async function KidsPassesPage() {
  const user = await hexclave.getUser();
  const [availablePasses, purchasedPasses] = await Promise.all([getAvailableHolidayPasses(), user ? getMyKidsPasses() : []]);

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Passes" back="/app/account" backLabel="Back to Account" />
      <div className="pt-4">
        <PassesManager availablePasses={availablePasses} purchasedPasses={purchasedPasses} isLoggedIn={!!user} />
      </div>
    </>
  );
}
