import type { Metadata } from "next";
import { CalendarRange } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getMyKidsBookings, getMyKidsEnrollments } from "@/features/kids/queries";
import { BookingsManager } from "@/features/kids/components/bookings-manager";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";

export const metadata: Metadata = {
  title: "Bookings · RUXs Kids",
  description: "Class requests, upcoming sessions and workshop seats for your children.",
};

export default async function KidsBookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const [bookings, enrollments, sp] = await Promise.all([getMyKidsBookings(), getMyKidsEnrollments(), searchParams]);
  const view = sp.view === "past" ? "past" : "upcoming";

  return (
    <ActivityScreen tone="kids" header={<ScreenHeader tone="kids" title="Kids bookings" back="/app/account" backLabel="Back to Account" />}>
      <BookingsManager initialBookings={bookings} initialEnrollments={enrollments} view={view} />
      <ListGroup tone="kids" label="Other bookings">
        <ListRow tone="kids" icon={CalendarRange} title="Other bookings" sub="Sessions with other providers" href="/app/bookings" />
      </ListGroup>
    </ActivityScreen>
  );
}
