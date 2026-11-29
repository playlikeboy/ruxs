import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronDown, Clock, LogIn, MapPin, ShieldCheck, Shapes, UsersRound } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { getKidsServiceById, getMyChildren } from "@/features/kids/queries";
import { hexclave } from "@/lib/auth/hexclave";
import { ServiceBookingForm } from "@/features/kids/components/service-booking-form";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { DetailScreen } from "@/components/app-ui/screen";
import { MediaHero } from "@/components/app-ui/media-hero";
import { FactList } from "@/components/app-ui/fact-list";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { PriceTag } from "@/components/app-ui/price-tag";
import { Pill } from "@/components/app-ui/pill";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";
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

const MODE_LABEL: Record<string, string> = { home: "Home visit", studio: "Studio", online: "Online" };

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
  const classes = (data.service.suitableClasses as string[] | null) ?? [];
  const ageText = formatAgeRange(data.service.minAge, data.service.maxAge);
  const modes = data.service.deliveryModes.map((m) => MODE_LABEL[m] ?? m).join(" or ");
  const description = data.service.description?.trim();
  const longAbout = (description?.length ?? 0) > 220;

  return (
    <DetailScreen
      tone="kids"
      className={user ? "pb-24" : undefined}
      header={<ScreenHeader tone="kids" title="Class" titleAs="span" back="/app/kids/activities" backLabel="Back to Classes" />}
      hero={
        <MediaHero
          tone="kids"
          cover={<CoverArt theme={`${data.category.id} ${data.category.name}`} label={data.category.name} />}
          pill={
            <Pill tone="good" icon={ShieldCheck}>
              Reviewed by RUXs
            </Pill>
          }
          title={data.service.title}
          meta={[data.vendor.name, data.vendor.area].filter(Boolean).join(" · ")}
          price={<PriceTag paise={data.service.pricePaise} unit="per session" size="lg" tone="kids" />}
        />
      }
    >
      <FactList
        tone="kids"
        items={[
          { icon: UsersRound, label: "Ages", value: classes.length > 0 ? `${ageText.replace(/^Ages? /, "")} · ${formatClassesList(classes)}` : ageText.replace(/^Ages? /, "") },
          { icon: Clock, label: "Duration", value: `${data.service.durationMinutes} min` },
          { icon: MapPin, label: "Where", value: data.vendor.area || "Near you" },
          { icon: Shapes, label: "Mode", value: modes || "Ask the teacher" },
        ]}
      />

      {description && (
        <Section title="About this class" tone="kids">
          {longAbout ? (
            <details className="group">
              <summary className="cursor-pointer list-none rounded-ui-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
                <p className="line-clamp-4 text-ui-body text-kids-ink group-open:hidden">{description}</p>
                <span className="mt-1 inline-flex min-h-11 items-center gap-1 text-ui-body font-semibold text-accent group-open:hidden">
                  Read more <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </span>
              </summary>
              <p className="whitespace-pre-line text-ui-body text-kids-ink">{description}</p>
            </details>
          ) : (
            <p className="whitespace-pre-line text-ui-body text-kids-ink">{description}</p>
          )}
        </Section>
      )}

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
            <AppButtonLink tone="kids" href={`/sign-in?next=/app/kids/services/${data.service.id}`}>
              Sign in
            </AppButtonLink>
          }
        />
      )}

      <Section title="Teacher" tone="kids">
        <ListGroup tone="kids" label="Teacher">
          <ListRow tone="kids" icon={UsersRound} title={data.vendor.name} sub={data.vendor.area ? `Classes in ${data.vendor.area}` : "See all their classes"} href={`/app/kids/providers/${data.vendor.slug}`} />
        </ListGroup>
      </Section>

      <p className="text-ui-caption text-kids-muted">
        You request a time and the teacher confirms it. Pay at the class; cancel from Bookings before it starts.
      </p>
    </DetailScreen>
  );
}
