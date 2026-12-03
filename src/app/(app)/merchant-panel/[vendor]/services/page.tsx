import { AppIcon } from "@/components/ui/app-icon";
import { requireVendorModule } from "@/lib/auth/session";
import { VENDOR_TYPE_INFO, allowedCategoryIds } from "@/core/vendor-types";
import { getMyItemDetails } from "@/features/vendor-types/queries";
import { ITEM_FIELDS, chipsFor } from "@/features/vendor-types/fields";
import { TypeFieldsForm } from "@/features/vendor-types/components/type-fields-form";
import { CalendarClock } from "lucide-react";
import { formatINR } from "@/core/money";
import { MODE_LABEL } from "@/core/booking";
import { getProviderServices } from "@/features/bookings/queries";
import { getCategories } from "@/features/platform/queries";
import { ArchiveServiceButton, ServiceForm } from "@/features/bookings/components/service-form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Services" };

export default async function ServicesPage({ params }: { params: Promise<{ vendor: string }> }) {
  const { vendor: slug } = await params;
  const { vendorType: type } = await requireVendorModule(slug, "services");
  const info = VENDOR_TYPE_INFO[type];
  const [{ access, rows }, all] = await Promise.all([getProviderServices(slug), getCategories()]);
  const allowed = allowedCategoryIds(type, access.vendor.categoryId);
  const categories = all.filter((c) => allowed.includes(c.id)).map((c) => ({ id: c.id, emoji: c.emoji, label: c.label }));
  const { details } = await getMyItemDetails(slug, rows.map((r) => r.service.id));
  const itemFields = ITEM_FIELDS[type];
  const isOwner = access.role === "owner";

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <PageHeader
        title={info.nouns.catalogue}
        description="The sessions clients can book with you. Times come from your Availability."
        action={isOwner ? <ServiceForm slug={slug} categories={categories} /> : undefined}
      />

      {rows.length === 0 ? (
        <EmptyState title="No services yet" description={`Add your first ${info.nouns.catalogueShort.toLowerCase().replace(/s$/, "")}. Clients book it in open slots from your hours.`} action={isOwner ? <ServiceForm slug={slug} categories={categories} triggerLabel="Add first service" /> : undefined} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ service: s, category: c }) => (
            <li key={s.id} className={"flex flex-col justify-between rounded-card border border-line p-4 " + (s.isActive ? "bg-surface" : "bg-bg")}>
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><AppIcon name={c.id} className="h-3.5 w-3.5" /> {c.label}</p>
                    <p className="mt-0.5 font-semibold text-ink">{s.name}</p>
                  </div>
                  <p className="shrink-0 text-base font-bold tabular-nums text-ink">{formatINR(s.pricePaise)}</p>
                </div>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted"><CalendarClock className="h-3.5 w-3.5" aria-hidden="true" /> {s.durationMinutes} min</p>
                {s.description && <p className="mt-2 line-clamp-2 text-xs text-muted">{s.description}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {s.modes.map((m) => <Badge key={m}>{MODE_LABEL[m] ?? m}</Badge>)}
                  {!s.isActive && <Badge tone="bad">Paused</Badge>}
                  {itemFields && chipsFor(itemFields, details.get(s.id)).map((chip) => (
                    <Badge key={chip} tone="warn">{chip}</Badge>
                  ))}
                </div>
                {isOwner && itemFields && (
                  <details className="group mt-3 rounded-control border border-line bg-bg/60 px-3 py-2">
                    <summary className="cursor-pointer list-none text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                      {info.label} details <span className="text-muted group-open:hidden">· edit</span>
                    </summary>
                    <div className="pt-3">
                      <TypeFieldsForm slug={slug} type={type} itemId={s.id} initial={details.get(s.id) ?? {}} submitLabel="Save details" compact />
                    </div>
                  </details>
                )}
              </div>
              {isOwner && (
                <div className="mt-3 flex items-center justify-end gap-4">
                  <ArchiveServiceButton slug={slug} id={s.id} name={s.name} />
                  <ServiceForm slug={slug} categories={categories} service={s} triggerLabel="Edit" triggerClassName="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-accent hover:underline" />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
