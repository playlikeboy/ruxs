import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, Home, MapPin, Star, Store, Video } from "lucide-react";
import { formatINR } from "@/core/money";
import { MODE_LABEL, canCancelBooking, formatSlotTime } from "@/core/booking";
import { dayLabelIST, todayIST } from "@/core/time";
import { getMyBooking } from "@/features/bookings/queries";
import { BookingStatus, PAYMENT_LABEL } from "@/features/bookings/components/booking-status";
import { CancelBookingButton } from "@/features/bookings/components/booking-buttons";
import { PayBookingButton } from "@/features/payments/components/pay-buttons";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Booking" };

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await getMyBooking(id);
  if (!row) notFound();
  const { booking: b } = row;
  const now = new Date();
  const ModeIcon = b.mode === "home" ? Home : b.mode === "online" ? Video : MapPin;
  const heldUntil = b.status === "held" && b.heldUntil != null && b.heldUntil > now ? b.heldUntil : null;
  const cancellable = b.status === "held" || (b.status === "confirmed" && canCancelBooking(b.startsAt, now, row.cancelCutoffHours));
  const where =
    b.mode === "home"
      ? b.address
      : b.mode === "studio"
        ? `${row.vendorName}, ${row.vendorArea}, ${row.vendorCity}`
        : "The provider shares a video link before the session.";

  return (
    <div className="pb-10">
      <ScreenHeader title={row.serviceName ?? "Session"} back="/app/bookings" backLabel="Back to Bookings" />
      <div className="space-y-6 px-4 pt-4">
        <section aria-label="Session" className="space-y-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[22px] font-bold leading-tight text-ink">{dayLabelIST(todayIST(b.startsAt))}</p>
            <BookingStatus status={b.status} />
          </div>
          <p className="text-[17px] tabular-nums text-ink">
            {formatSlotTime(b.startsAt)} – {formatSlotTime(b.endsAt)}
            {row.durationMinutes ? ` · ${row.durationMinutes} min` : ""}
          </p>
          <p className="flex items-start gap-1.5 pt-1 text-[15px] text-muted">
            <ModeIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">
              {MODE_LABEL[b.mode] ?? b.mode} · {where}
            </span>
          </p>
          <p className="text-[13px] tabular-nums text-muted">{b.number}</p>
          {b.status === "held" && !heldUntil && <p className="pt-1 text-[15px] font-semibold text-warn">The 15-minute hold ran out. Book again to get a slot.</p>}
          {b.status === "cancelled" && <p className="pt-1 text-[15px] text-bad">{b.cancelReason ?? "This session was cancelled."}</p>}
        </section>

        <ListGroup label="Booking details">
          <ListRow href={`/app/store/${row.vendorSlug}`} icon={Store} title={row.vendorName} sub="With" />
          <ListRow
            title={formatINR(b.pricePaise)}
            sub={`${b.paymentMode === "online" ? "Online" : "At the session"} · ${PAYMENT_LABEL[b.paymentStatus] ?? b.paymentStatus}`}
          />
        </ListGroup>
        {b.notes && <p className="break-words text-[15px] text-muted">Your note: {b.notes}</p>}

        <div className="space-y-3">
          {heldUntil && (
            <>
              <p className="text-[15px] text-muted">Your slot is held until {formatSlotTime(heldUntil)}.</p>
              <PayBookingButton bookingId={b.id} pricePaise={b.pricePaise} />
            </>
          )}
          {["done", "cancelled", "no_show"].includes(b.status) && (
            <Link href={`/app/store/${row.vendorSlug}`} className={actionClass("daily", "secondary", "w-full")}>
              <CalendarClock className="h-4 w-4" aria-hidden="true" /> Book again
            </Link>
          )}
          {cancellable && (
            <div className="text-center">
              <CancelBookingButton bookingId={b.id} className="inline-flex min-h-11 items-center rounded-control px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
              <p className="text-[13px] text-muted">Free up to {row.cancelCutoffHours} h before the session.</p>
            </div>
          )}
          {b.status === "done" && (
            <div className="text-center">
              <Link
                href={`/app/store/${row.vendorSlug}#reviews`}
                className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <Star className="h-4 w-4" aria-hidden="true" /> Rate {row.vendorName}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
