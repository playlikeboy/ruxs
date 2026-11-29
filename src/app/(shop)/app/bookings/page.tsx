import { CalendarClock, Dumbbell, Sparkles } from "lucide-react";
import { MODE_LABEL, formatSlotTime } from "@/core/booking";
import { addDaysIST, dayLabelIST, todayIST } from "@/core/time";
import { getMyBookings } from "@/features/bookings/queries";
import { BookingStatusPill } from "@/features/bookings/components/booking-status";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { LinkTabs } from "@/components/app-ui/link-tabs";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButtonLink } from "@/components/app-ui/button";

export const metadata = { title: "Sessions" };

type BookingListRow = Awaited<ReturnType<typeof getMyBookings>>[number];

const monthFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short" });
const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric" });

/** The session's date as a 56px calendar tile, used as the row's media. */
function DateTile({ at }: { at: Date }) {
  return (
    <span className="flex h-14 w-14 flex-col items-center justify-center bg-sunken text-center">
      <span className="text-ui-caption font-semibold uppercase text-muted">{monthFmt.format(at)}</span>
      <span className="text-ui-title font-bold tabular-nums text-ink">{dayFmt.format(at)}</span>
    </span>
  );
}

function rowFor(r: BookingListRow) {
  return (
    <ListRow
      key={r.booking.id}
      href={`/app/bookings/${r.booking.id}`}
      media={<DateTile at={r.booking.startsAt} />}
      title={r.serviceName ?? "Session"}
      status={<BookingStatusPill status={r.booking.status} />}
      sub={`${formatSlotTime(r.booking.startsAt)} · ${r.vendorName} · ${MODE_LABEL[r.booking.mode] ?? r.booking.mode}`}
    />
  );
}

/** Upcoming: Today, Tomorrow, This week, Later. Past: This week, Earlier. */
function byTime(rows: BookingListRow[], upcoming: boolean) {
  const today = todayIST();
  const groups = new Map<string, BookingListRow[]>();
  for (const r of rows) {
    const day = todayIST(r.booking.startsAt);
    const title = upcoming
      ? day <= today
        ? "Today"
        : day === addDaysIST(today, 1)
          ? "Tomorrow"
          : day <= addDaysIST(today, 6)
            ? "This week"
            : "Later"
      : day >= addDaysIST(today, -6)
        ? "This week"
        : "Earlier";
    groups.set(title, [...(groups.get(title) ?? []), r]);
  }
  return Array.from(groups, ([title, list]) => ({ title, list }));
}

export default async function MyBookingsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view: rawView } = await searchParams;
  const view = rawView === "past" ? "past" : "upcoming";
  const rows = await getMyBookings();
  const now = new Date();
  const upcoming = rows.filter((r) => r.booking.endsAt > now && ["held", "confirmed"].includes(r.booking.status)).reverse();
  const upcomingIds = new Set(upcoming.map((r) => r.booking.id));
  const past = rows.filter((r) => !upcomingIds.has(r.booking.id));
  const shown = view === "past" ? past : upcoming;

  return (
    <ActivityScreen
      header={<ScreenHeader title="Sessions" subtitle="Trainers, physio and other services" back="/app/account" backLabel="Back to Account" />}
      tabs={
        rows.length > 0 ? (
          <LinkTabs
            label="Sessions"
            active={view}
            items={[
              { key: "upcoming", label: "Upcoming", href: "/app/bookings", count: upcoming.length },
              { key: "past", label: "Past", href: "/app/bookings?view=past", count: past.length },
            ]}
          />
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <AppEmptyState
          icon={CalendarClock}
          title="No sessions yet"
          body="Book a trainer or physiotherapist near you. Your sessions show up here."
          action={
            <AppButtonLink href="/app/category/fitness" icon={Dumbbell}>
              Find a trainer
            </AppButtonLink>
          }
        />
      ) : shown.length === 0 ? (
        <AppEmptyState
          size="compact"
          framed
          icon={CalendarClock}
          title={view === "past" ? "No past sessions" : "Nothing booked ahead"}
          body={view === "past" ? "Finished and cancelled sessions show up here." : "Book your next session from the store you used."}
          action={
            <AppButtonLink variant="secondary" href={view === "past" ? "/app/bookings" : "/app/bookings?view=past"}>
              {view === "past" ? "See upcoming" : "See past sessions"}
            </AppButtonLink>
          }
        />
      ) : (
        byTime(shown, view === "upcoming").map((g) => (
          <Section key={g.title} title={g.title} lead={g.title === "Today" || g.title === "Tomorrow" ? dayLabelIST(todayIST(g.list[0]!.booking.startsAt), "") : undefined}>
            <ListGroup label={`${g.title} sessions`}>{g.list.map(rowFor)}</ListGroup>
          </Section>
        ))
      )}

      <ListGroup label="Kids bookings">
        <ListRow href="/app/kids/bookings" icon={Sparkles} title="Kids class bookings" sub="Classes and workshops for your child" />
      </ListGroup>
    </ActivityScreen>
  );
}
