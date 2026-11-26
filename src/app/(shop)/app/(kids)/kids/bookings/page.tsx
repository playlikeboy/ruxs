import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getMyKidsBookings, getMyKidsEnrollments } from "@/features/kids/queries";
import { BookingsManager } from "@/features/kids/components/bookings-manager";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { LinkTabs } from "@/components/app-ui/link-tabs";

export const metadata: Metadata = {
  title: "Bookings · RUXs Kids",
  description: "Class requests, upcoming sessions and workshop seats for your children.",
};

const BOOKING_TABS = [
  { key: "kids", label: "Kids classes", href: "/app/kids/bookings" },
  { key: "other", label: "Other sessions", href: "/app/bookings" },
];

export default async function KidsBookingsPage() {
  await requireUser();
  const [bookings, enrollments] = await Promise.all([getMyKidsBookings(), getMyKidsEnrollments()]);

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Bookings" back="/app/account" backLabel="Back to Account" />
      <div className="space-y-6 pt-4">
        <LinkTabs label="Booking type" items={BOOKING_TABS} active="kids" tone="kids" />
        <BookingsManager initialBookings={bookings} initialEnrollments={enrollments} />
      </div>
    </>
  );
}
