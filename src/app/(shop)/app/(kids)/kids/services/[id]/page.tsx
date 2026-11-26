import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, LogIn, UsersRound } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { getKidsServiceById, getMyChildren } from "@/features/kids/queries";
import { hexclave } from "@/lib/auth/hexclave";
import { ServiceBookingForm } from "@/features/kids/components/service-booking-form";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { PriceTag } from "@/components/app-ui/price-tag";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { formatAgeRange, formatClassesList } from "@/core/kids/age-eligibility";
import { getSlotCalendar } from "@/features/bookings/queries";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await getKidsServiceById(id);
  if (!data) return { title: "Class not found" };
  return {
    title: `${data.service.title} · RUXs Kids`,
    description: data.service.description ?? `Book ${data.service.title} by ${data.vendor.name} on RUXs Kids.`,
  };
}

const MODE_LABEL: Record<string, string> = { home: "At your home", studio: "At the studio", online: "Online" };

export default async function KidsServiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getKidsServiceById(id);
  if (!data) notFound();

  const user = await hexclave.getUser();
  const [children, calendar] = user
    ? await Promise.all([
        getMyChildren(),
        getSlotCalendar({ vendorId: data.vendor.id, durationMinutes: data.service.durationMinutes, noticeMinutes: data.vendor.bookingNoticeMinutes, days: 14 }),
      ])
    : [[], []];
  const ageText = formatAgeRange(data.service.minAge, data.service.maxAge);
  const classes = (data.service.suitableClasses as string[] | null) ?? [];
  const classText = classes.length > 0 ? formatClassesList(classes) : "";

  const modes = data.service.deliveryModes.map((m) => MODE_LABEL[m] ?? m).join(" or ");
  const facts = [`${ageText}${classText ? ` · ${classText}` : ""}`, `${data.service.durationMinutes} min`, modes].filter(Boolean).join(" · ");
  const sub = ["Taught by", data.vendor.area].filter(Boolean).join(" · ");

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Class" back="/app/kids/activities" backLabel="Back to Classes" />

      <div className="space-y-8 pb-4">
        <section aria-labelledby="class-title">
          <div className="-mx-4">
            <CoverArt theme={`${data.category.id} ${data.category.name}`} label={data.category.name} className="h-36 w-full" />
          </div>
          <h2 id="class-title" className="mt-4 font-kids text-[22px] font-semibold leading-tight text-kids-ink">{data.service.title}</h2>
          <p className="mt-1 text-[15px] tabular-nums text-kids-ink/75">{facts}</p>
          <PriceTag paise={data.service.pricePaise} unit="per session, paid at the class" size="lg" tone="kids" className="mt-3" />
        </section>

        <ListGroup tone="kids" label="Class details">
          <ListRow tone="kids" icon={UsersRound} title={data.vendor.name} sub={sub} href={`/app/kids/providers/${data.vendor.slug}`} />
          {data.service.description && (
            <li>
              <details className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-start gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-kids-ink">About this class</span>
                    <span className="mt-0.5 line-clamp-3 text-[15px] leading-relaxed text-kids-ink/75 group-open:hidden">{data.service.description}</span>
                  </span>
                  <ChevronDown className="mt-0.5 h-5 w-5 shrink-0 text-kids-ink/40 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <p className="whitespace-pre-line px-4 pb-4 text-[15px] leading-relaxed text-kids-ink/75">{data.service.description}</p>
              </details>
            </li>
          )}
        </ListGroup>

        {user ? (
          <ServiceBookingForm
            service={{
              id: data.service.id,
              title: data.service.title,
              description: data.service.description,
              minAge: data.service.minAge,
              maxAge: data.service.maxAge,
              suitableClasses: classes,
              durationMinutes: data.service.durationMinutes,
              deliveryModes: data.service.deliveryModes,
              pricePaise: data.service.pricePaise,
              materialFeePolicy: data.service.materialFeePolicy,
              materialFeePaise: data.service.materialFeePaise,
              vendor: { id: data.vendor.id, name: data.vendor.name, slug: data.vendor.slug, area: data.vendor.area },
              materials: data.materials,
            }}
            childProfiles={children}
            calendar={calendar}
          />
        ) : (
          <AppEmptyState
            tone="kids"
            framed
            icon={LogIn}
            title="Sign in to book"
            body="Pick your child and a time; the teacher confirms it."
            action={
              <Link href={`/sign-in?next=/app/kids/services/${data.service.id}`} className={actionClass("kids")}>
                Sign in
              </Link>
            }
          />
        )}
      </div>
    </>
  );
}
