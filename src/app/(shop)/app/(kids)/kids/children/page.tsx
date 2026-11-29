import type { Metadata } from "next";
import { getMyChildren } from "@/features/kids/queries";
import { ChildrenManager } from "@/features/kids/components/children-manager";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SettingsScreen } from "@/components/app-ui/screen";

export const metadata: Metadata = {
  title: "My children · RUXs Kids",
  description: "Your children's profiles, used to book classes and workshops that fit their age.",
};

export default async function KidsChildrenPage() {
  const children = await getMyChildren();

  return (
    <SettingsScreen tone="kids" header={<ScreenHeader tone="kids" title="Children" back="/app/account" backLabel="Back to Account" />}>
      <ChildrenManager initialChildren={children} />
    </SettingsScreen>
  );
}
