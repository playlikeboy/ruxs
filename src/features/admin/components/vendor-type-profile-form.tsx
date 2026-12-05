"use client";

import { useRouter } from "next/navigation";
import type { VendorType } from "@/core/vendor-types";
import { adminSaveTypeProfile } from "@/features/admin/vendor-actions";
import { TypeFieldsForm } from "@/features/vendor-types/components/type-fields-form";
import type { FieldValues } from "@/features/vendor-types/fields";

/** The merchant's own type-profile form, saved by vendor id so it also works for suspended stores. */
export function VendorTypeProfileForm({ vendorId, slug, type, initial }: { vendorId: string; slug: string; type: VendorType; initial: FieldValues }) {
  const router = useRouter();
  return (
    <TypeFieldsForm
      slug={slug}
      type={type}
      initial={initial}
      submitLabel="Save profile"
      save={async (values) => {
        const res = await adminSaveTypeProfile({ vendorId, values });
        if (res.ok) router.refresh();
        return res;
      }}
    />
  );
}
