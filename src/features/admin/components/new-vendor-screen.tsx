import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { slugify } from "@/core/vendor-admin";
import { VendorForm } from "@/features/admin/components/vendor-form";
import { EMPTY_VENDOR, type OnboardCategory } from "@/features/admin/components/vendor-form-values";
import type { getApplication } from "@/features/applications/queries";

type Application = NonNullable<Awaited<ReturnType<typeof getApplication>>>;

export interface ApplicationDuplicates {
  vendors: { id: string; name: string; status: string }[];
  applications: { id: string; businessName: string; status: string }[];
}

/** Shell for /admin/vendors/new (pick a type) and /admin/vendors/new/[type] (fill the form). */
export function NewVendorScreen({
  categories,
  categoryId = "",
  unknownType,
  app,
  duplicates,
}: {
  categories: OnboardCategory[];
  categoryId?: string;
  unknownType?: string;
  app: Application | null;
  /** Stores and other applications already on the applicant's phone number. */
  duplicates?: ApplicationDuplicates | null;
}) {
  const chosen = categories.find((c) => c.id === categoryId);
  const initial = {
    ...EMPTY_VENDOR,
    categoryId,
    businessType: chosen?.fulfilment === "booking" ? ("booking" as const) : ("delivery" as const),
    ...(app
      ? { name: app.businessName, slug: slugify(app.businessName), phone: app.phone, area: app.area, city: app.city, description: app.details ?? "", applicationId: app.id }
      : {}),
  };
  return (
    <div className="max-w-3xl space-y-5 p-4 sm:p-6">
      <Link href={app ? "/admin/applications" : "/admin/vendors"} className="inline-flex min-h-11 items-center gap-1 rounded-control text-sm font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {app ? "Applications" : "Vendors"}
      </Link>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{chosen ? `New ${chosen.label.toLowerCase()} vendor` : "New vendor"}</h1>
        <p className="mt-1 text-sm text-muted">Creates the store and a merchant login. The login ID is the store URL; the password is generated and shown once.</p>
      </div>
      <div className="rounded-card border border-line bg-surface p-4 sm:p-5">
        {unknownType && (
          <p role="alert" className="mb-4 rounded-[10px] bg-butter px-3 py-2 text-sm text-warn">
            There is no business type called &ldquo;{unknownType}&rdquo;. Pick one below.
          </p>
        )}
        {app && (
          <p className="mb-4 rounded-[10px] bg-mint px-3 py-2 text-sm text-good">
            Prefilled from {app.ownerName}&apos;s application. Add their UPI ID and confirm the details you verified on the call.
          </p>
        )}
        {app && app.status === "approved" && app.vendorId && (
          <p role="alert" className="mb-4 rounded-[10px] bg-butter px-3 py-2 text-sm text-warn">
            This application is already approved.{" "}
            <Link href={`/admin/vendors/${app.vendorId}`} className="font-semibold underline">
              Open its store
            </Link>{" "}
            instead of creating another.
          </p>
        )}
        {duplicates && (duplicates.vendors.length > 0 || duplicates.applications.length > 0) && (
          <div className="mb-4 rounded-[10px] bg-butter px-3 py-2 text-sm text-warn">
            <p className="font-semibold">This phone number is already known</p>
            <ul className="mt-0.5 space-y-0.5">
              {duplicates.vendors.map((v) => (
                <li key={v.id}>
                  Store:{" "}
                  <Link href={`/admin/vendors/${v.id}`} className="font-semibold underline">
                    {v.name}
                  </Link>{" "}
                  ({v.status})
                </li>
              ))}
              {duplicates.applications.map((d) => (
                <li key={d.id}>
                  Another application: {d.businessName} ({d.status})
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* key: a fresh form per type, so switching type never carries stale state */}
        <VendorForm key={categoryId} initial={initial} categories={categories} />
      </div>
    </div>
  );
}
