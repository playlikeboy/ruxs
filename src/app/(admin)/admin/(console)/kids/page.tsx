import type { Metadata } from "next";
import { getAdminKidsConsoleData } from "@/features/kids/queries";
import { getAdminKidsConsole } from "@/features/admin/ops-queries";
import { AdminKidsConsoleManager } from "@/features/kids/components/admin-kids-console-manager";

export const metadata: Metadata = {
  title: "Kids Zone",
  description: "Vet kids providers, moderate parent reviews and control what is listed.",
};

const TABS = ["providers", "listings", "reviews", "passes"] as const;

export default async function AdminKidsConsolePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  // Both queries call requireAdmin().
  const [data, legacy] = await Promise.all([getAdminKidsConsole(), getAdminKidsConsoleData()]);

  return (
    <AdminKidsConsoleManager
      initialTab={(TABS as readonly string[]).includes(tab ?? "") ? (tab as (typeof TABS)[number]) : "providers"}
      providers={data.providers}
      classes={data.classes}
      workshops={data.workshops}
      reviews={data.reviews}
      passes={legacy.passes}
    />
  );
}
