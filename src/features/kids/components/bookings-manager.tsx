"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, ChevronDown, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/components/ui/cn";
import { canGuardianCancel, guardianStatusLabel, isReviewEligible } from "@/core/kids/booking-status";
import { formatINR } from "@/core/money";
import { todayIST } from "@/core/time";
import {
  cancelKidsBookingAction,
  cancelWorkshopEnrollmentAction,
  submitKidsReviewAction,
} from "../actions";
import { ListGroup } from "@/components/app-ui/list-row";
import { Pill, type PillTone } from "@/components/app-ui/pill";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";

interface BookingRow {
  booking: {
    id: string;
    number: string;
    startsAt: Date;
    endsAt: Date;
    deliveryMode: string;
    address: string | null;
    priceSnapshotPaise: number;
    materialFeeSnapshotPaise: number;
    bookingStatus: string;
    paymentStatus: string;
  };
  service: {
    id: string;
    title: string;
  } | null;
  child: {
    id: string;
    displayName: string;
    schoolClass: string | null;
  };
  vendor: {
    id: string;
    name: string;
    slug: string;
  };
}

interface EnrollmentRow {
  enrollment: {
    id: string;
    status: string;
    priceSnapshotPaise: number;
    createdAt: Date;
  };
  workshop: {
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    venueOrMode: string;
  };
  child: {
    id: string;
    displayName: string;
    schoolClass: string | null;
  };
  vendor: {
    id: string;
    name: string;
    slug: string;
  };
}

// Fixed locale and zone so server and browser render the same text (no hydration mismatch).
const dateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

const cancelButton =
  "inline-flex min-h-11 items-center rounded-full border border-bad/30 bg-white px-4 text-[15px] font-semibold text-bad hover:bg-bad/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink disabled:opacity-50";

/** Status is a word plus colour: good once confirmed/done, warn while waiting, bad when cancelled. */
function classTone(status: string, startsAt: Date): PillTone {
  if (status === "confirmed" || status === "completed") return "good";
  if (status === "cancelled") return "bad";
  if (status === "held") return startsAt > new Date() ? "warn" : "neutral";
  return "neutral";
}

function seatTone(status: string): PillTone {
  if (status === "confirmed" || status === "completed") return "good";
  if (status === "cancelled") return "bad";
  return "neutral";
}

function seatLabel(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function BookingsManager({
  initialBookings,
  initialEnrollments,
}: {
  initialBookings: BookingRow[];
  initialEnrollments: EnrollmentRow[];
}) {
  const router = useRouter();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [reviewingBooking, setReviewingBooking] = useState<BookingRow | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const today = todayIST();

  // The native dialog gives focus trapping, Escape to close and an inert background.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (reviewingBooking && !dialog.open) dialog.showModal();
    if (!reviewingBooking && dialog.open) dialog.close();
  }, [reviewingBooking]);

  const openReview = (row: BookingRow) => {
    setRating(5);
    setReviewText("");
    setReviewError(null);
    setReviewingBooking(row);
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm("Cancel this booking?")) return;
    setActionError(null);
    setCancellingId(bookingId);

    const res = await cancelKidsBookingAction({
      bookingId,
      reason: "Guardian requested cancellation via app",
    });

    setCancellingId(null);
    if (!res.ok) {
      setActionError(res.error);
    } else {
      router.refresh();
    }
  };

  const handleCancelEnrollment = async (enrollmentId: string) => {
    if (!confirm("Cancel this workshop seat?")) return;
    setActionError(null);
    setCancellingId(enrollmentId);

    const res = await cancelWorkshopEnrollmentAction({
      enrollmentId,
      reason: "Guardian requested cancellation via app",
    });

    setCancellingId(null);
    if (!res.ok) {
      setActionError(res.error);
    } else {
      router.refresh();
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingBooking) return;
    setIsSubmitting(true);
    setReviewError(null);

    const res = await submitKidsReviewAction({
      vendorId: reviewingBooking.vendor.id,
      bookingId: reviewingBooking.booking.id,
      rating,
      reviewText: reviewText.trim() || undefined,
    });

    setIsSubmitting(false);
    if (!res.ok) {
      setReviewError(res.error);
    } else {
      setReviewingBooking(null);
      toast.success("Thanks for your review. It helps other parents.");
      router.refresh();
    }
  };

  const now = new Date();
  const classRows = initialBookings.map((row) => {
    const startDate = new Date(row.booking.startsAt);
    return { row, startDate, upcoming: startDate > now && row.booking.bookingStatus !== "cancelled" };
  });
  const seatRows = initialEnrollments.map((row) => ({
    row,
    upcoming: row.workshop.endDate >= today && row.enrollment.status !== "cancelled",
  }));
  const upcomingClasses = classRows.filter((c) => c.upcoming).sort((x, y) => x.startDate.getTime() - y.startDate.getTime());
  const pastClasses = classRows.filter((c) => !c.upcoming);
  const upcomingSeats = seatRows.filter((w) => w.upcoming);
  const pastSeats = seatRows.filter((w) => !w.upcoming);
  const upcomingCount = upcomingClasses.length + upcomingSeats.length;
  const pastCount = pastClasses.length + pastSeats.length;

  const classItem = ({ row, startDate }: { row: BookingRow; startDate: Date }) => {
    const { booking, service, child, vendor } = row;
    const canReview = isReviewEligible(booking.bookingStatus);
    const canCancel = canGuardianCancel(booking.bookingStatus, startDate);
    const total = booking.priceSnapshotPaise + (booking.materialFeeSnapshotPaise || 0);
    return (
      <li key={booking.id} className="px-4 py-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold text-kids-ink">{service?.title ?? "Activity session"}</h3>
            <p className="truncate text-[13px] tabular-nums text-kids-ink/75">
              {child.displayName} · {dateFmt.format(startDate)}, {timeFmt.format(startDate)}
            </p>
            <p className="truncate text-[13px] tabular-nums text-kids-ink/75">
              {vendor.name} · {formatINR(total)}
              <span className="sr-only">, ref {booking.number}</span>
            </p>
          </div>
          <Pill tone={classTone(booking.bookingStatus, startDate)}>{guardianStatusLabel(booking.bookingStatus, startDate)}</Pill>
        </div>
        {(canReview || canCancel) && (
          <div className="mt-2 flex justify-end">
            {canReview ? (
              <button type="button" onClick={() => openReview(row)} className={actionClass("kids", "secondary", "min-h-11 px-4")}>
                <Star className="h-4 w-4" aria-hidden="true" />
                Leave a review
              </button>
            ) : (
              <button type="button" disabled={cancellingId === booking.id} onClick={() => handleCancelBooking(booking.id)} className={cancelButton}>
                {cancellingId === booking.id ? "Cancelling…" : booking.bookingStatus === "held" ? "Withdraw request" : "Cancel booking"}
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  const seatItem = ({ row }: { row: EnrollmentRow }) => {
    const { enrollment, workshop, child, vendor } = row;
    const canCancel = enrollment.status === "confirmed" && workshop.startDate > today;
    const dates = workshop.startDate === workshop.endDate ? workshop.startDate : `${workshop.startDate} – ${workshop.endDate}`;
    return (
      <li key={enrollment.id} className="px-4 py-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold text-kids-ink">{workshop.title}</h3>
            <p className="truncate text-[13px] tabular-nums text-kids-ink/75">
              {child.displayName} · {dates}
            </p>
            <p className="truncate text-[13px] tabular-nums text-kids-ink/75">
              {vendor.name} · {formatINR(enrollment.priceSnapshotPaise)}
            </p>
          </div>
          <Pill tone={seatTone(enrollment.status)}>{seatLabel(enrollment.status)}</Pill>
        </div>
        {canCancel && (
          <div className="mt-2 flex justify-end">
            <button type="button" disabled={cancellingId === enrollment.id} onClick={() => handleCancelEnrollment(enrollment.id)} className={cancelButton}>
              {cancellingId === enrollment.id ? "Cancelling…" : "Cancel seat"}
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      {actionError && (
        <p role="alert" className="text-[15px] font-semibold text-bad">
          {actionError}
        </p>
      )}

      {upcomingCount === 0 ? (
        <AppEmptyState
          tone="kids"
          framed
          icon={CalendarClock}
          title="No upcoming bookings"
          body="Find a class and request a time that suits your child."
          action={
            <Link href="/app/kids/activities" className={actionClass("kids")}>
              Find a class
            </Link>
          }
        />
      ) : (
        <section aria-labelledby="kids-upcoming" className="space-y-3">
          <h2 id="kids-upcoming" className="font-kids text-[17px] font-semibold text-kids-ink">Upcoming</h2>
          <ListGroup tone="kids" label="Upcoming bookings">
            {upcomingClasses.map(classItem)}
            {upcomingSeats.map(seatItem)}
          </ListGroup>
        </section>
      )}

      {pastCount > 0 && (
        <ListGroup tone="kids" label="Past bookings">
          <li>
            <details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold text-kids-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1 truncate">
                  Past bookings <span className="font-normal text-kids-ink/75 tabular-nums">({pastCount})</span>
                </span>
                <ChevronDown className="h-5 w-5 shrink-0 text-kids-ink/40 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <ul role="list" className="divide-y divide-kids-ink/10 border-t border-kids-ink/10">
                {pastClasses.map(classItem)}
                {pastSeats.map(seatItem)}
              </ul>
            </details>
          </li>
        </ListGroup>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="kids-review-title"
        onClose={() => setReviewingBooking(null)}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-[20px] border border-kids-ink/10 bg-white p-0 text-kids-ink backdrop:bg-black/50"
      >
        {reviewingBooking && (
          <form onSubmit={handleSubmitReview} className="p-5">
            <h2 id="kids-review-title" className="text-lg font-semibold">Review this session</h2>
            <p className="mt-0.5 text-sm text-kids-ink/65">
              {reviewingBooking.service?.title ?? "Activity session"} with {reviewingBooking.vendor.name}
            </p>

            <fieldset className="mt-3">
              <legend className="text-sm font-semibold">Rating</legend>
              <div className="mt-1 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(s)}
                    aria-pressed={s === rating}
                    aria-label={`${s} ${s === 1 ? "star" : "stars"}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-kids-ink/5"
                  >
                    <Star className={cn("h-6 w-6", s <= rating ? "fill-kids-sunny text-warn" : "text-kids-ink/25")} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </fieldset>

            <label htmlFor="kids-review-text" className="mt-3 block text-sm font-semibold">
              Comments (optional)
            </label>
            <textarea
              id="kids-review-text"
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              maxLength={1000}
              placeholder="How did your child find the session?"
              className="mt-1 w-full rounded-[12px] border border-kids-ink/15 p-2.5 text-base text-kids-ink placeholder:text-kids-ink/45"
              rows={3}
            />

            {reviewError && (
              <p role="alert" className="mt-3 rounded-[12px] bg-bad/5 p-2.5 text-sm font-medium text-bad">
                {reviewError}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setReviewingBooking(null)} className={actionClass("kids", "secondary")}>
                Cancel
              </button>
              <button type="submit" disabled={isSubmitting} className={actionClass("kids")}>
                {isSubmitting ? "Posting…" : "Submit review"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
