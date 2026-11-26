import Link from "next/link";
import { CalendarClock, ChevronDown } from "lucide-react";
import { MODE_LABEL, formatSlotTime } from "@/core/booking";
import { dayLabelIST, todayIST } from "@/core/time";
import { getMyBookings } from "@/features/bookings/queries";
import { BookingStatus } from "@/features/bookings/components/booking-status";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { LinkTabs } from "@/components/app-ui/link-tabs";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Bookings" };

const BOOKING_TABS = [
  { key: "kids", label: "Kids classes", href: "/app/kids/bookings" },
  { key: "other", label: "Other sessions", href: "/app/bookings" },
];

type BookingListRow = Awaited<ReturnType<typeof getMyBookings>>[number];

/** Day and time in a 48px block, used as the row's media. */
function DateBlock({ at }: { at: Date }) {
  return (
    <span className="flex h-12 w-14 flex-col items-center justify-center bg-app-canvas text-center leading-tight">
      <span className="text-[13px] font-semibold text-muted">{dayLabelIST(todayIST(at)).split(",")[0]}</span>
      <span className="text-[13px] font-bold tabular-nums text-ink">{formatSlotTime(at)}</span>
    </span>
  );
}

function rowFor(r: BookingListRow) {
  return (
    <ListRow
      key={r.booking.id}
      href={`/app/bookings/${r.booking.id}`}
      media={<DateBlock at={r.booking.startsAt} />}
      title={r.serviceName ?? "Session"}
      sub={`${r.vendorName} · ${MODE_LABEL[r.booking.mode] ?? r.booking.mode}`}
      trailing={<BookingStatus status={r.booking.status} />}
    />
  );
}

export default async function MyBookingsPage() {
  const rows = await getMyBookings();
  const now = new Date();
  const upcoming = rows.filter((r) => r.booking.endsAt > now && ["held", "confirmed"].includes(r.booking.status)).reverse();
  const upcomingIds = new Set(upcoming.map((r) => r.booking.id));
  const past = rows.filter((r) => !upcomingIds.has(r.booking.id));

  return (
    <div className="pb-10">
      <ScreenHeader title="Bookings" back="/app/account" backLabel="Back to Account" />
      <div className="space-y-8 px-4 pt-4">
        <LinkTabs label="Booking type" items={BOOKING_TABS} active="other" />

        {rows.length === 0 ? (
          <AppEmptyState
            icon={CalendarClock}
            title="No sessions yet"
            body="Book a trainer or physiotherapist near you."
            action={
              <Link href="/app/category/fitness" className={actionClass()}>
                Find a trainer
              </Link>
            }
          />
        ) : (
          <>
            <Section title="Upcoming">
              {upcoming.length > 0 ? (
                <ListGroup label="Upcoming sessions">{upcoming.map(rowFor)}</ListGroup>
              ) : (
                <p className="text-[15px] text-muted">Nothing booked ahead.</p>
              )}
            </Section>

            {past.length > 0 && (
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-control text-[17px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                  <span>
                    Past <span className="text-[15px] font-normal tabular-nums text-muted">({past.length})</span>
                  </span>
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <ListGroup label="Past sessions" className="mt-3">
                  {past.map(rowFor)}
                </ListGroup>
              </details>
            )}
          </>
        )}
      </div>
    </div>
  );
}
