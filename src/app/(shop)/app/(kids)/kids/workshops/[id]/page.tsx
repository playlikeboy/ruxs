import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, CalendarRange, LogIn, MapPin, Armchair, UsersRound } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { getKidsWorkshopById, getMyChildren } from "@/features/kids/queries";
import { hexclave } from "@/lib/auth/hexclave";
import { WorkshopEnrollForm } from "@/features/kids/components/workshop-enroll-form";
import { formatDateRange, istNoon, kidsDateFmt } from "@/features/kids/components/booking-display";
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
import { clockLabel } from "@/lib/clock";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await getKidsWorkshopById(id);
  if (!data) return { title: "Workshop not found" };
  return {
    title: `${data.workshop.title} · RUXs Kids`,
    description: data.workshop.description ?? `Reserve a seat for ${data.workshop.title} by ${data.vendor.name} on RUXs Kids.`,
  };
}

function sessionDay(date: string): string {
  const at = istNoon(date);
  return Number.isNaN(at.getTime()) ? date : kidsDateFmt.format(at);
}

export default async function KidsWorkshopDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getKidsWorkshopById(id);
  if (!data) notFound();

  const user = await hexclave.getUser();
  const children = user ? await getMyChildren() : [];
  const { workshop, vendor, category, sessions, availability } = data;
  const classes = (workshop.eligibleClasses as string[] | null) ?? [];
  const ages = formatAgeRange(workshop.minAge, workshop.maxAge).replace(/^Ages? /, "");
  const dates = formatDateRange(workshop.startDate, workshop.endDate);
  const { remainingSeats, isAlmostFull, isFull } = availability;

  const seatsPill = isFull ? (
    <Pill tone="bad">Full</Pill>
  ) : (
    <Pill tone={isAlmostFull ? "warn" : "good"}>
      <span className="tabular-nums">{`${remainingSeats} ${remainingSeats === 1 ? "seat" : "seats"} left`}</span>
    </Pill>
  );

  return (
    <DetailScreen
      tone="kids"
      className={user && !isFull ? "pb-24" : undefined}
      header={<ScreenHeader tone="kids" title="Workshop" titleAs="span" back="/app/kids/workshops" backLabel="Back to Workshops" />}
      hero={
        <MediaHero
          tone="kids"
          cover={<CoverArt theme={`${category.id} ${category.name}`} label={category.name} />}
          pill={<Pill tone="info" icon={CalendarDays}>{dates}</Pill>}
          title={workshop.title}
          meta={`Hosted by ${vendor.name}`}
          price={<PriceTag paise={workshop.pricePaise} unit="per child" size="lg" tone="kids" />}
        />
      }
    >
      <FactList
        tone="kids"
        items={[
          { icon: CalendarRange, label: "When", value: dates },
          { icon: UsersRound, label: "Ages", value: classes.length ? `${ages} · ${formatClassesList(classes)}` : ages },
          { icon: Armchair, label: "Seats", value: seatsPill },
          { icon: MapPin, label: "Where", value: workshop.venueOrMode || "Shared before day one" },
        ]}
      />

      {(workshop.description || workshop.materialsDescription) && (
        <Section title="What they'll do" tone="kids">
          {workshop.description && <p className="whitespace-pre-line text-ui-body text-kids-ink">{workshop.description}</p>}
          {workshop.materialsDescription && (
            <p className="text-ui-body text-kids-muted">
              <span className="font-semibold text-kids-ink">Included: </span>
              {workshop.materialsDescription}
            </p>
          )}
        </Section>
      )}

      <Section title="Sessions" tone="kids">
        {sessions.length === 0 ? (
          <p className="text-ui-body text-kids-muted">The host shares session times before the first day.</p>
        ) : (
          <ListGroup tone="kids" label="Sessions">
            {sessions.map((sess, idx) => (
              <li key={sess.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control bg-kids-sunken text-ui-body font-semibold tabular-nums text-kids-ink" aria-hidden="true">
                  {idx + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ui-body font-semibold tabular-nums text-kids-ink">
                    <span className="sr-only">Session {idx + 1}: </span>
                    {sessionDay(sess.sessionDate)}
                  </span>
                  <span className="block truncate text-ui-caption tabular-nums text-kids-muted">
                    {clockLabel(sess.startTime)} – {clockLabel(sess.endTime)}
                    {sess.venueOrMode ? ` · ${sess.venueOrMode}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ListGroup>
        )}
      </Section>

      {user ? (
        <WorkshopEnrollForm
          workshopId={workshop.id}
          pricePaise={workshop.pricePaise}
          capacity={workshop.capacity}
          enrolledCount={data.enrolledCount}
          isFull={isFull}
          childProfiles={children}
        />
      ) : (
        <AppEmptyState
          tone="kids"
          framed
          icon={LogIn}
          title="Sign in to reserve a seat"
          body="Choose your child and hold their seat."
          action={
            <AppButtonLink tone="kids" href={`/sign-in?next=/app/kids/workshops/${workshop.id}`}>
              Sign in
            </AppButtonLink>
          }
        />
      )}

      <Section title="Host" tone="kids">
        <ListGroup tone="kids" label="Host">
          <ListRow tone="kids" icon={UsersRound} title={vendor.name} sub={vendor.area ? `Classes in ${vendor.area}` : "See all their classes"} href={`/app/kids/providers/${vendor.slug}`} />
        </ListGroup>
      </Section>

      <div className="space-y-1 text-ui-caption text-kids-muted">
        {workshop.cancellationPolicy && (
          <p>
            <span className="font-semibold text-kids-ink">Cancellation: </span>
            {workshop.cancellationPolicy}
          </p>
        )}
        {workshop.address && (
          <p>
            <span className="font-semibold text-kids-ink">Venue: </span>
            {workshop.address}
          </p>
        )}
      </div>
    </DetailScreen>
  );
}
