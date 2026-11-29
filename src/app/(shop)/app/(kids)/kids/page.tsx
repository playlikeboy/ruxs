import type { ReactNode } from "react";
import { CalendarCheck, MapPin, Package } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { HubScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AgeLinks } from "@/components/app-ui/age-links";
import { SearchField } from "@/components/app-ui/search-field";
import { MediaCard, CardList } from "@/components/app-ui/media-card";
import { Pill } from "@/components/app-ui/pill";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink, IconLink } from "@/components/app-ui/button";
import { KidsActivityCard } from "@/features/kids/components/kids-activity-card";
import { KidsWorkshopCard } from "@/features/kids/components/kids-workshop-card";
import { KidsSafetyGuarantee } from "@/features/kids/components/kids-safety-guarantee";
import { classStatusTone, formatDateRange, kidsDateFmt, kidsTimeFmt, seatStatusLabel, seatStatusTone } from "@/features/kids/components/booking-display";
import { getKidsActivities, getKidsKits, getKidsWorkshops, getMyKidsBookings, getMyKidsEnrollments } from "@/features/kids/queries";
import { guardianStatusLabel } from "@/core/kids/booking-status";
import { todayIST } from "@/core/time";
import { KIDS_CATEGORIES, type KidsCategoryId } from "@/core/kids";

export const metadata = { title: "RUXs Kids" };

const TOPICS: KidsCategoryId[] = ["stem", "arts", "logic", "sports", "music"];

type NextUp = { title: string; sub: string; status: ReactNode; at: number };

/** The household's next class or workshop seat, if any: the hub's one "about you right now" row. */
async function nextUp(): Promise<NextUp | null> {
  const [bookings, seats] = await Promise.all([getMyKidsBookings(), getMyKidsEnrollments()]);
  const now = Date.now();
  const today = todayIST();
  const items: NextUp[] = [];
  for (const { booking, service, child } of bookings) {
    const at = new Date(booking.startsAt);
    if (at.getTime() <= now || booking.bookingStatus === "cancelled") continue;
    items.push({
      title: service?.title ?? "Class session",
      sub: `${child.displayName} · ${kidsDateFmt.format(at)}, ${kidsTimeFmt.format(at)}`,
      status: <Pill tone={classStatusTone(booking.bookingStatus, at)}>{guardianStatusLabel(booking.bookingStatus, at)}</Pill>,
      at: at.getTime(),
    });
  }
  for (const { enrollment, workshop, child } of seats) {
    if (workshop.endDate < today || enrollment.status === "cancelled") continue;
    items.push({
      title: workshop.title,
      sub: `${child.displayName} · ${formatDateRange(workshop.startDate, workshop.endDate)}`,
      status: <Pill tone={seatStatusTone(enrollment.status)}>{seatStatusLabel(enrollment.status)}</Pill>,
      at: new Date(`${workshop.startDate}T00:00:00+05:30`).getTime(),
    });
  }
  return items.sort((a, b) => a.at - b.at)[0] ?? null;
}

export default async function KidsHomePage() {
  const [activities, workshops, kits, next] = await Promise.all([getKidsActivities(), getKidsWorkshops(), getKidsKits(), nextUp()]);
  const nothingNearby = activities.length === 0 && workshops.length === 0 && kits.length === 0;

  const header = (
    <ScreenHeader
      tone="kids"
      title="Kids"
      back="/app"
      backLabel="Back to Explore"
      action={<IconLink tone="kids" icon={CalendarCheck} label="Bookings" href="/app/kids/bookings" />}
    />
  );

  const lead = next ? (
    <ListGroup tone="kids" label="Next up">
      <ListRow tone="kids" icon={CalendarCheck} title={next.title} sub={next.sub} status={next.status} href="/app/kids/bookings" />
    </ListGroup>
  ) : undefined;

  return (
    <HubScreen tone="kids" header={header} lead={lead}>
      <SearchField tone="kids" action="/app/kids/activities" label="Search classes" placeholder="Dance, chess, robotics…" />

      {nothingNearby ? (
        <AppEmptyState
          tone="kids"
          framed
          icon={MapPin}
          title="No kids classes near you yet"
          body="We show providers that serve your area. Check the address on your account."
          action={
            <AppButtonLink tone="kids" variant="secondary" href="/app/account">
              Check my address
            </AppButtonLink>
          }
        />
      ) : (
        <>
          <Section title="Child's age" tone="kids">
            <AgeLinks tone="kids" />
          </Section>

          <Section title="Topics" tone="kids" href="/app/kids/activities" linkLabel="All classes">
            <Rail label="Topics">
              {TOPICS.map((id) => (
                <RailItem key={id} width="sm">
                  <MediaCard tone="kids" aspect="wide" href={`/app/kids/activities?topic=${id}`} title={KIDS_CATEGORIES[id].shortLabel} cover={<CoverArt theme={id} />} />
                </RailItem>
              ))}
            </Rail>
          </Section>

          {activities.length > 0 && (
            <Section title="Popular classes" href="/app/kids/activities" tone="kids">
              <CardList label="Popular classes">
                {activities.slice(0, 3).map((a) => (
                  <li key={a.id}>
                    <KidsActivityCard item={a} />
                  </li>
                ))}
              </CardList>
            </Section>
          )}

          {workshops.length > 0 && (
            <Section title="Workshops and camps" href="/app/kids/workshops" tone="kids">
              <Rail label="Workshops and camps">
                {workshops.slice(0, 6).map((w) => (
                  <RailItem key={w.id} width="md">
                    <KidsWorkshopCard item={w} />
                  </RailItem>
                ))}
              </Rail>
            </Section>
          )}
        </>
      )}

      <Section title="More for families" tone="kids">
        <ListGroup tone="kids" label="More for families">
          {kits.length > 0 && <ListRow tone="kids" icon={Package} title="Learning kits" sub="From stores near you" href="/app/kids/kits" />}
          <KidsSafetyGuarantee />
        </ListGroup>
      </Section>
    </HubScreen>
  );
}
