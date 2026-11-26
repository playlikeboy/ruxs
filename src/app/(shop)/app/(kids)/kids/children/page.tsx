import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { getMyChildren } from "@/features/kids/queries";
import { ChildrenManager } from "@/features/kids/components/children-manager";
import { ScreenHeader } from "@/components/app-ui/screen-header";

export const metadata: Metadata = {
  title: "My children · RUXs Kids",
  description: "Your children's profiles, used to book classes and workshops that fit their age.",
};

export default async function KidsChildrenPage() {
  const children = await getMyChildren();

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Children" back="/app/account" backLabel="Back to Account" />
      <div className="space-y-6 pt-4">
        <p className="flex items-center gap-2 text-[15px] text-kids-ink/75">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          Private. Teachers see only the child you book for.
        </p>
        <ChildrenManager initialChildren={children} />
      </div>
    </>
  );
}
