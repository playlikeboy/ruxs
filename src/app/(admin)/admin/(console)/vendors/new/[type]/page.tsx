import type { Metadata } from "next";
import { NewVendorScreen } from "@/features/admin/components/new-vendor-screen";
import { getOnboardCategories } from "@/features/admin/queries";
import { getCategories } from "@/features/platform/queries";
import { getApplication, getApplicationDuplicates } from "@/features/applications/queries";

export const dynamic = "force-dynamic";

/** Accepts a category id (/new/kids_stem, /new/other) or a vendor type (/new/store opens its first category). */
function resolve(categories: { id: string; vendorType?: string | null; label: string }[], type: string) {
  return categories.find((c) => c.id === type) ?? categories.find((c) => c.vendorType === type);
}

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }): Promise<Metadata> {
  const { type } = await params;
  try {
    const categories = await getCategories();
    const chosen = resolve(categories, type);
    return { title: chosen ? `New vendor · ${chosen.label}` : "New vendor" };
  } catch {
    return { title: "New vendor" };
  }
}

export default async function NewVendorOfTypePage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ application?: string }>;
}) {
  const [{ type }, { application: applicationId }] = await Promise.all([params, searchParams]);
  const validId = applicationId && /^[0-9a-f-]{36}$/.test(applicationId) ? applicationId : null;
  const [categories, app] = await Promise.all([getOnboardCategories(), validId ? getApplication(validId) : null]);
  const chosen = resolve(categories, type);
  // Unknown type: show the picker with a note rather than a dead end.
  const duplicates = app ? await getApplicationDuplicates(app) : null;
  return <NewVendorScreen categories={categories} categoryId={chosen?.id} unknownType={chosen ? undefined : type} app={app} duplicates={duplicates} />;
}
